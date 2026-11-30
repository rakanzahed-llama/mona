import { timingSafeEqual } from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { logServerError } from '~/lib/errors.server'
import { runDailyReminders } from '~/lib/reminders.server'
import { pushConfigured } from '~/lib/push.server'
import { serverEnv } from '~/lib/server-env.server'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

function authorised(header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

/**
 * Daily reminders, called by Vercel Cron (see vercel.json) with CRON_SECRET as a
 * Bearer token. Anything else gets 401. Returns only counts.
 */
export const Route = createFileRoute('/api/cron/reminders')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const env = serverEnv()
        if (!env.CRON_SECRET) return json(503, { error: 'CRON_SECRET is not set' })
        if (!authorised(request.headers.get('authorization'), env.CRON_SECRET)) return json(401, { error: 'Unauthorized' })
        if (!pushConfigured()) return json(503, { error: 'Push keys are not set' })
        try {
          const today = new Date().toISOString().slice(0, 10)
          return json(200, { today, ...(await runDailyReminders(today)) })
        } catch (e) {
          await logServerError('/api/cron/reminders', e)
          return json(500, { error: 'Reminders failed' })
        }
      },
    },
  },
})
