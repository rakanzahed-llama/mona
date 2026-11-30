import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getServerSupabase } from '~/lib/supabase/supabase.server'
import { getServiceSupabase } from '~/lib/supabase/service.server'
import { verifiedUserId } from '~/lib/mfa.server'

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
    const { error } = await getServiceSupabase().auth.admin.deleteUser(userId)
    if (error) {
      console.error('Delete my data failed:', error.status)
      return { ok: false }
    }
    // End the session on this device too (the cookies are cleared in the browser after).
    await getServerSupabase().auth.signOut({ scope: 'local' }).catch(() => undefined)
    return { ok: true }
  })
