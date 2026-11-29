import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getServerSupabase } from '~/lib/supabase/supabase.server'
import { getServiceSupabase } from '~/lib/supabase/service.server'

/**
 * "Delete my data": permanently deletes her account. Every table references her
 * user with ON DELETE CASCADE, so all her rows go with it (tests/rls proves it).
 * She must type DELETE to confirm, and it only ever deletes the signed-in user.
 */
export const deleteMyAccount = createServerFn({ method: 'POST' })
  .validator(z.object({ confirm: z.literal('DELETE') }))
  .handler(async (): Promise<{ ok: boolean }> => {
    const claims = await getServerSupabase().auth.getClaims()
    if (claims.error || !claims.data) return { ok: false }
    const userId = claims.data.claims.sub
    const { error } = await getServiceSupabase().auth.admin.deleteUser(userId)
    if (error) {
      console.error('Delete my data failed:', error.status)
      return { ok: false }
    }
    // End the session on this device too (the cookies are cleared in the browser after).
    await getServerSupabase().auth.signOut({ scope: 'local' }).catch(() => undefined)
    return { ok: true }
  })
