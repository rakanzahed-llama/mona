import type { Supabase } from './supabase/client'

/**
 * True when she has turned on two-step sign-in but this session hasn't passed it yet.
 * `aal` comes from her verified session claims. The database enforces the same rule
 * (public.mfa_ok), so this only decides where to send her.
 */
export async function needsSecondStep(db: Supabase, aal: unknown): Promise<boolean> {
  if (aal === 'aal2') return false
  const { data, error } = await db.rpc('mfa_ok')
  // If the check itself fails, err on the side of asking for the code.
  return error ? true : data === false
}

/** The signed-in user for a server route or function, only once any second step is done. */
export async function verifiedUserId(db: Supabase): Promise<string | null> {
  const claims = await db.auth.getClaims()
  if (claims.error || !claims.data) return null
  if (await needsSecondStep(db, claims.data.claims.aal)) return null
  return claims.data.claims.sub
}
