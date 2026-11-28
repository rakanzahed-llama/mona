import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { getServerSupabase } from '~/lib/supabase/supabase.server'

const Query = z.object({ code: z.string().min(1).max(2048) })

/** Finishes Google sign-in and email confirmation: swaps the one-time code for a session cookie. */
export const Route = createFileRoute('/auth/callback')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const parsed = Query.safeParse({ code: url.searchParams.get('code') })
        let to = '/login?error=link'
        if (parsed.success) {
          const { error } = await getServerSupabase().auth.exchangeCodeForSession(parsed.data.code)
          if (!error) to = '/home'
        }
        return new Response(null, { status: 303, headers: { Location: to } })
      },
    },
  },
})
