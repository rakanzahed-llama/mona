import { createFileRoute } from '@tanstack/react-router'
import { DEMO_COOKIE } from '~/lib/demo'

/** "See an example first": turns on demo mode for this browser session, then opens Home. */
export const Route = createFileRoute('/demo')({
  server: {
    handlers: {
      GET: () =>
        new Response(null, {
          status: 303,
          headers: { Location: '/home', 'Set-Cookie': `${DEMO_COOKIE}=1; Path=/; SameSite=Lax`, 'Cache-Control': 'no-store' },
        }),
    },
  },
})
