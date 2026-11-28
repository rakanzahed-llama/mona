import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { publicEnv } from '~/lib/env'
import type { Database } from './database.types'

export type Supabase = SupabaseClient<Database>

let client: Supabase | undefined

/** Browser client. Uses the public key only; Row-Level Security limits it to her own rows. */
export function getBrowserSupabase(): Supabase {
  client ??= createBrowserClient<Database>(publicEnv.VITE_SUPABASE_URL, publicEnv.VITE_SUPABASE_ANON_KEY)
  return client
}
