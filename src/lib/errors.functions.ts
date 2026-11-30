import { createServerFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { z } from 'zod'
import { logError } from './errors.server'
import { getServerSupabase } from './supabase/supabase.server'

const Report = z.object({
  message: z.string().max(2000),
  stack: z.string().max(8000).nullable(),
  route: z.string().max(500),
})

/** The browser reports an error it caught. It's scrubbed and rate limited before saving. */
export const reportError = createServerFn({ method: 'POST' })
  .validator(Report)
  .handler(async ({ data }): Promise<void> => {
    const claims = await getServerSupabase()
      .auth.getClaims()
      .catch(() => null)
    const userId = claims?.data?.claims.sub ?? null
    await logError({ source: 'client', message: data.message, stack: data.stack, route: data.route, userAgent: getRequestHeader('user-agent') ?? null }, userId)
  })
