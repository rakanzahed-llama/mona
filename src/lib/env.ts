import { z } from 'zod'

/**
 * Public settings, safe in the browser. Secrets (service-role key, database URL,
 * Anthropic key) are never read here and never get a VITE_ prefix.
 */
const PublicEnv = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_ANON_KEY: z.string().min(20),
  /** Push reminders. Optional: without it, reminders can't be turned on. */
  VITE_VAPID_PUBLIC_KEY: z.string().min(20).optional(),
})

export const publicEnv = PublicEnv.parse({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  VITE_VAPID_PUBLIC_KEY: import.meta.env.VITE_VAPID_PUBLIC_KEY || undefined,
})
