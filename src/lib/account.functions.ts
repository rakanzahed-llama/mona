import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getServerSupabase } from '~/lib/supabase/supabase.server'
import { getServiceSupabase } from '~/lib/supabase/service.server'
import { verifiedUserId } from '~/lib/mfa.server'
import { revokeAllLiveBanks } from '~/lib/bank-live.server'

/**
 * "Delete my data": permanently deletes her account. Every table references her
 * user with ON DELETE CASCADE, so all her rows go with it (tests/rls proves it).
 * She must type DELETE to confirm, and it only ever deletes the signed-in user.
 */
export const deleteMyAccount = createServerFn({ method: 'POST' })
  .validator(z.object({ confirm: z.literal('DELETE') }))
  .handler(async (): Promise<{ ok: boolean }> => {
    // Only a fully signed-in session (including any second step) can delete the account.
    const userId = await verifiedUserId(getServerSupabase())
    if (!userId) return { ok: false }
    // Files in storage aren't removed by deleting the user, so delete her documents first.
    if (!(await deleteAllFiles(userId))) return { ok: false }
    // Stop the bank sharing her data with us before her connection rows go.
    await revokeAllLiveBanks(userId).catch(() => undefined)
    const { error } = await getServiceSupabase().auth.admin.deleteUser(userId)
    if (error) {
      console.error('Delete my data failed:', error.status)
      return { ok: false }
    }
    // End the session on this device too (the cookies are cleared in the browser after).
    await getServerSupabase().auth.signOut({ scope: 'local' }).catch(() => undefined)
    return { ok: true }
  })

/** Deletes every file in her storage folder. True when the folder is empty. */
async function deleteAllFiles(userId: string): Promise<boolean> {
  const bucket = getServiceSupabase().storage.from('documents')
  for (let round = 0; round < 50; round++) {
    const { data, error } = await bucket.list(userId, { limit: 100 })
    if (error) return false
    if (!data.length) return true
    const rm = await bucket.remove(data.map((f) => `${userId}/${f.name}`))
    if (rm.error) return false
  }
  return false
}
