import { createServerClient } from '@supabase/ssr'
import { getCookies, setCookie } from '@tanstack/react-start/server'
import { publicEnv } from '~/lib/env'
import type { Database } from './database.types'
import type { Supabase } from './client'

/**
 * Server client for the current request, acting as the signed-in user (session from cookies).
 * Server-only: import it inside server functions and server routes.
 */
export function getServerSupabase(): Supabase {
  return createServerClient<Database>(publicEnv.VITE_SUPABASE_URL, publicEnv.VITE_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => Object.entries(getCookies()).map(([name, value]) => ({ name, value })),
      setAll: (cookies) => {
        for (const { name, value, options } of cookies) setCookie(name, value, options)
      },
    },
  })
}
