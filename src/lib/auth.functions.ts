import { createServerFn } from '@tanstack/react-start'
import { getServerSupabase } from '~/lib/supabase/supabase.server'

export interface SessionUser {
  id: string
  email: string | null
  /** True once she has finished onboarding. */
  onboarded: boolean
}

/** The signed-in user for this request, verified on the server, or null. */
export const getSessionUser = createServerFn({ method: 'GET' }).handler(async (): Promise<SessionUser | null> => {
  const db = getServerSupabase()
  const { data, error } = await db.auth.getClaims()
  if (error || !data) return null
  const { sub, email } = data.claims
  const profile = await db.from('profiles').select('onboarded_at').eq('user_id', sub).maybeSingle()
  return { id: sub, email: typeof email === 'string' ? email : null, onboarded: !!profile.data?.onboarded_at }
})
