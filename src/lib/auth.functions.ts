import { createServerFn } from '@tanstack/react-start'
import { getServerSupabase } from '~/lib/supabase/supabase.server'

export interface SessionUser {
  id: string
  email: string | null
}

/** The signed-in user for this request, verified on the server, or null. */
export const getSessionUser = createServerFn({ method: 'GET' }).handler(async (): Promise<SessionUser | null> => {
  const { data, error } = await getServerSupabase().auth.getClaims()
  if (error || !data) return null
  const { sub, email } = data.claims
  return { id: sub, email: typeof email === 'string' ? email : null }
})
