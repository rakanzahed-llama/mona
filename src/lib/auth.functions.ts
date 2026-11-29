import { createServerFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'
import { DEMO_COOKIE } from '~/lib/demo'
import { DEMO_USER_ID } from '~/lib/fixtures/demo'
import { getServerSupabase } from '~/lib/supabase/supabase.server'

export interface SessionUser {
  id: string
  email: string | null
  /** True once she has finished onboarding. */
  onboarded: boolean
  /** Looking around with example data: not signed in, nothing is saved. */
  demo: boolean
}

/** The signed-in user for this request, verified on the server, or null. */
export const getSessionUser = createServerFn({ method: 'GET' }).handler(async (): Promise<SessionUser | null> => {
  const db = getServerSupabase()
  const { data, error } = await db.auth.getClaims()
  if (error || !data) return null
  const { sub, email } = data.claims
  const profile = await db.from('profiles').select('onboarded_at').eq('user_id', sub).maybeSingle()
  return { id: sub, email: typeof email === 'string' ? email : null, onboarded: !!profile.data?.onboarded_at, demo: false }
})

/** Who is viewing the app: the signed-in user, or the example household if she chose to look around. */
export const getViewer = createServerFn({ method: 'GET' }).handler(async (): Promise<SessionUser | null> => {
  const user = await getSessionUser()
  if (user) return user
  if (getCookie(DEMO_COOKIE) === '1') return { id: DEMO_USER_ID, email: null, onboarded: true, demo: true }
  return null
})
