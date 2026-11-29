/**
 * Ask Mona cost and limits. Prices are Claude Opus 5.5 list prices, per million
 * tokens. Fallback models (used only if Opus declines a message) are counted at
 * the same rates: an estimate, which is fine for a safety cap.
 */
export const MODEL = 'claude-opus-5-5'

const PER_MTOK = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 }

export interface TokenUsage {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

export const emptyUsage = (): TokenUsage => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return { input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite }
}

/** Tokens from an API response's usage, counting every attempt if a fallback model ran. */
export function usageFrom(u: unknown): TokenUsage {
  const one = (x: Record<string, unknown>): TokenUsage => ({
    input: Number(x.input_tokens ?? 0) || 0,
    output: Number(x.output_tokens ?? 0) || 0,
    cacheRead: Number(x.cache_read_input_tokens ?? 0) || 0,
    cacheWrite: Number(x.cache_creation_input_tokens ?? 0) || 0,
  })
  if (!u || typeof u !== 'object') return emptyUsage()
  const iterations = (u as { iterations?: unknown }).iterations
  if (Array.isArray(iterations) && iterations.length) return iterations.reduce<TokenUsage>((t, it) => addUsage(t, one((it ?? {}) as Record<string, unknown>)), emptyUsage())
  return one(u as Record<string, unknown>)
}

/** Estimated cost in US dollars. */
export function costUsd(u: TokenUsage): number {
  const c = (u.input * PER_MTOK.input + u.output * PER_MTOK.output + u.cacheRead * PER_MTOK.cacheRead + u.cacheWrite * PER_MTOK.cacheWrite) / 1_000_000
  return Math.round(c * 1_000_000) / 1_000_000
}

export type LimitReason = 'per_minute' | 'per_day' | 'monthly_cap'

export const LIMIT_MESSAGE: Record<LimitReason, string> = {
  per_minute: 'I need a short pause before the next question. Try again in a minute.',
  per_day: 'That’s all the questions I can answer today. Your numbers are all on the Home and Budget pages, and I’ll be here tomorrow.',
  monthly_cap: 'I’ve reached this month’s limit for questions. Everything else in Mona still works, and I’ll be back on the 1st.',
}
