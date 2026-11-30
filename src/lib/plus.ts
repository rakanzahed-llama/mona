/**
 * Mona Plus status for the browser. Plus only gates adding new things (planning tools,
 * uploads, inviting a helper, live bank connections, higher Ask Mona limits). Anything
 * she already made stays hers to see, download and delete when Plus ends.
 */
import { useQuery } from '@tanstack/react-query'
import { useIsDemo, useUserId } from './household'
import { getBrowserSupabase } from './supabase/client'

export interface PlusStatus {
  active: boolean
  /** When it ends, if active. */
  until: string | null
  loaded: boolean
}

export const plusKey = (userId: string) => ['plus', userId] as const

export function usePlus(): PlusStatus {
  const demo = useIsDemo()
  const userId = useUserId()
  const q = useQuery({
    queryKey: plusKey(userId),
    enabled: !demo,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await getBrowserSupabase().from('plus_redemptions').select('plus_until').eq('user_id', userId).order('plus_until', { ascending: false }).limit(1)
      if (error) throw error
      const until = data[0]?.plus_until ?? null
      return until && new Date(until) > new Date() ? until : null
    },
  })
  // The example household shows what Plus looks like.
  if (demo) return { active: true, until: null, loaded: true }
  return { active: !!q.data, until: q.data ?? null, loaded: q.isSuccess }
}

/** What Plus includes, in one place for Profile, the terms and the upgrade notes. */
export const PLUS_FEATURES = [
  ['Plan ahead', 'A three-month look ahead, and “what if” planning for big decisions.'],
  ['Documents', 'Keep agreements, court orders and receipts in one private place, and ask Mona about them.'],
  ['Trusted helper', 'Let a counsellor, lawyer or friend see the parts you choose, read-only.'],
  ['Live bank connections', 'Transactions arrive by themselves (coming soon).'],
  ['More Ask Mona', '150 questions a day instead of 30.'],
] as const
