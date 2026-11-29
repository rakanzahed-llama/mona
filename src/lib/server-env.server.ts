import { z } from 'zod'

/**
 * Server-only secrets and settings. Import only from server functions and server
 * routes. Nothing here has a VITE_ prefix, so Vite never puts it in the browser bundle.
 */
const ServerEnv = z.object({
  ANTHROPIC_API_KEY: z.string().min(20, 'ANTHROPIC_API_KEY is missing'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20, 'SUPABASE_SERVICE_ROLE_KEY is missing'),
  /** Monthly Ask Mona spend per user, in US dollars. */
  MONA_AI_MONTHLY_CAP_USD: z.coerce.number().positive().default(5),
  /** Messages per user per minute and per day. */
  MONA_AI_PER_MINUTE: z.coerce.number().int().positive().default(6),
  MONA_AI_PER_DAY: z.coerce.number().int().positive().default(80),
})
export type ServerEnv = z.infer<typeof ServerEnv>

let cached: ServerEnv | null = null

export function serverEnv(): ServerEnv {
  if (cached) return cached
  // Local runs: read .env.local if the host hasn't set the variables (deploy targets set them).
  if (!process.env.ANTHROPIC_API_KEY) {
    try {
      process.loadEnvFile('.env.local')
    } catch {
      /* no file: rely on the host's environment */
    }
  }
  cached = ServerEnv.parse(process.env)
  return cached
}
