import { createServerFn } from '@tanstack/react-start'
import { verifiedUserId } from './mfa.server'
import { pushConfigured, sendReminder } from './push.server'
import { getServerSupabase } from './supabase/supabase.server'

/** "Send a test": a reminder to each of her devices, so she can see what they look like. */
export const sendTestReminder = createServerFn({ method: 'POST' }).handler(async (): Promise<{ sent: number; configured: boolean }> => {
  if (!pushConfigured()) return { sent: 0, configured: false }
  const db = getServerSupabase()
  const userId = await verifiedUserId(db)
  if (!userId) return { sent: 0, configured: true }
  // Her own devices and settings, read as her (Row-Level Security applies).
  const [subs, profile] = await Promise.all([db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId), db.from('profiles').select('discreet_mode').eq('user_id', userId).single()])
  let sent = 0
  for (const s of subs.data ?? []) {
    const outcome = await sendReminder(s, 'test', !!profile.data?.discreet_mode)
    if (outcome === 'sent') sent++
    else if (outcome === 'gone') await db.from('push_subscriptions').delete().eq('id', s.id)
  }
  return { sent, configured: true }
})
