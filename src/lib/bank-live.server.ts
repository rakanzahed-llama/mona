/**
 * Live bank connections (Mona Plus). The plumbing is here; no provider is connected yet.
 *
 * To add one (Plaid in the US, Lean or Tarabut in the GCC):
 * 1. Create the provider account and keys (a paid service: ask first, see CLAUDE.md).
 * 2. Implement LiveBankProvider below, server-side only, reading its keys from server-env.
 * 3. Add it to PROVIDERS. Synced transactions go through importOps (bank-actions.ts), so
 *    every one still lands in the review inbox and her rules and suggestions apply.
 * Provider tokens are stored in bank_connections.provider_ref, never bank passwords.
 */
import type { ImportedRow } from './bank'

export interface LinkSession {
  /** What the provider's own sign-in widget needs (e.g. Plaid's link_token). */
  linkToken: string
  expiresAt: string
}

export interface LiveBankProvider {
  readonly id: 'plaid' | 'lean' | 'tarabut'
  readonly label: string
  /** Where it works, for choosing one by her country. */
  readonly countries: readonly string[]
  /** True when its keys are set on this server. */
  configured(): boolean
  /** Starts the provider's sign-in for her (she enters her bank details with the provider, never in Mona). */
  createLinkSession(userId: string): Promise<LinkSession>
  /** Swaps the provider's one-time result for a long-lived reference to store in bank_connections.provider_ref. */
  exchange(publicToken: string): Promise<{ providerRef: string; institution: string; accountNames: string[] }>
  /** New transactions since the last sync, in the same shape as a statement upload. */
  sync(providerRef: string, since: string | null): Promise<ImportedRow[]>
  /** Revokes access at the provider when she disconnects. */
  disconnect(providerRef: string): Promise<void>
}

const PROVIDERS: LiveBankProvider[] = []

export function liveProviders(): LiveBankProvider[] {
  return PROVIDERS.filter((p) => p.configured())
}
