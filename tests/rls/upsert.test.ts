/**
 * The bank inbox saves with bulk upserts. Prove an upsert can't be used to take
 * over or overwrite another user's row by reusing its id.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { config } from 'dotenv'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

config({ path: '.env.local', quiet: true })
const URL = process.env.VITE_SUPABASE_URL ?? ''
const ANON = process.env.VITE_SUPABASE_ANON_KEY ?? ''
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
const noSession = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(URL, SERVICE, noSession)
const runId = randomBytes(4).toString('hex')

async function makeUser(label: string): Promise<{ id: string; db: SupabaseClient }> {
  const email = `mona-rls-${runId}-${label}@example.com`
  const password = randomBytes(18).toString('base64url')
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error || !data.user) throw error ?? new Error('createUser failed')
  const db = createClient(URL, ANON, noSession)
  const s = await db.auth.signInWithPassword({ email, password })
  if (s.error) throw s.error
  return { id: data.user.id, db }
}

let a: { id: string; db: SupabaseClient }
let b: { id: string; db: SupabaseClient }
const ids = { cat: randomUUID(), tx: randomUUID(), item: randomUUID(), rule: randomUUID() }

beforeAll(async () => {
  ;[a, b] = await Promise.all([makeUser('ua'), makeUser('ub')])
  const must = (r: { error: unknown }) => {
    if (r.error) throw r.error
  }
  must(await a.db.from('budget_categories').insert({ id: ids.cat, name: 'Dining out', bucket: 'flexible', monthly_limit: 100 }))
  must(await a.db.from('transactions').insert({ id: ids.tx, category_id: ids.cat, amount: 20, spent_on: '2026-11-02', source: 'csv' }))
  must(await a.db.from('bank_items').insert({ id: ids.item, description: 'Cafe', amount: 20, posted_on: '2026-11-02', external_id: 'csv:x', status: 'included', transaction_id: ids.tx }))
  must(await a.db.from('bank_rules').insert({ id: ids.rule, match_text: 'cafe', display_name: 'Cafe', action: 'categorize', category_id: ids.cat }))
})

afterAll(async () => {
  await Promise.all([a, b].filter(Boolean).map((u) => admin.auth.admin.deleteUser(u.id)))
})

describe('upserts can’t cross users', () => {
  it('bank item', async () => {
    const r = await b.db.from('bank_items').upsert({ id: ids.item, description: 'Hijacked', amount: 1, posted_on: '2026-11-02', status: 'review' })
    expect(r.error).not.toBeNull()
    const row = await admin.from('bank_items').select('user_id, description, status').eq('id', ids.item).single()
    expect(row.data).toEqual({ user_id: a.id, description: 'Cafe', status: 'included' })
  })

  it('transaction', async () => {
    const r = await b.db.from('transactions').upsert({ id: ids.tx, category_id: ids.cat, amount: 999, spent_on: '2026-11-02' })
    expect(r.error).not.toBeNull()
    const row = await admin.from('transactions').select('user_id, amount').eq('id', ids.tx).single()
    expect(row.data).toEqual({ user_id: a.id, amount: 20 })
  })

  it('rule', async () => {
    const r = await b.db.from('bank_rules').upsert({ id: ids.rule, match_text: 'cafe', display_name: 'Cafe', action: 'skip' })
    expect(r.error).not.toBeNull()
    const row = await admin.from('bank_rules').select('user_id, action').eq('id', ids.rule).single()
    expect(row.data).toEqual({ user_id: a.id, action: 'categorize' })
  })

  it('bulk delete of someone else’s ids does nothing', async () => {
    await b.db.from('bank_items').delete().in('id', [ids.item])
    await b.db.from('transactions').delete().in('id', [ids.tx])
    const left = await admin.from('bank_items').select('id').eq('id', ids.item)
    const tx = await admin.from('transactions').select('id').eq('id', ids.tx)
    expect(left.data).toHaveLength(1)
    expect(tx.data).toHaveLength(1)
  })

  it('her own bulk upsert works, including a status change and a new row', async () => {
    const newId = randomUUID()
    const r = await a.db.from('bank_items').upsert([
      { id: ids.item, connection_id: null, external_id: 'csv:x', description: 'Cafe', amount: 20, posted_on: '2026-11-02', account_name: null, status: 'review', suggested_category_id: ids.cat, suggest_skip: false, reason: null, skipped_by_rule: false, auto_included: false, transaction_id: null },
      { id: newId, connection_id: null, external_id: 'csv:y', description: 'Bus', amount: 3, posted_on: '2026-11-03', account_name: null, status: 'review', suggested_category_id: null, suggest_skip: false, reason: null, skipped_by_rule: false, auto_included: false, transaction_id: null },
    ])
    expect(r.error).toBeNull()
    const rows = await a.db.from('bank_items').select('id, status, user_id').order('posted_on')
    expect(rows.data).toEqual([
      { id: ids.item, status: 'review', user_id: a.id },
      { id: newId, status: 'review', user_id: a.id },
    ])
  })
})
