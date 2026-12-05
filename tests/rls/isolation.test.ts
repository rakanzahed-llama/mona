/**
 * Proves Row-Level Security keeps every user's data private.
 *
 * Creates two throwaway users (A and B) in the real Supabase project, gives A one
 * row in every table, then checks that B, and someone not signed in, can't read,
 * change, delete or forge A's rows, and can't point their own rows at A's data.
 * Finally deletes A and checks that none of her rows are left.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { config } from 'dotenv'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

config({ path: '.env.local', quiet: true })
const URL = process.env.VITE_SUPABASE_URL ?? ''
const ANON = process.env.VITE_SUPABASE_ANON_KEY ?? ''
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
if (!URL || !ANON || !SERVICE) throw new Error('Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY in .env.local')

const noSession = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(URL, SERVICE, noSession)
const anon = createClient(URL, ANON, noSession)

interface TestUser {
  id: string
  db: SupabaseClient
}

const runId = randomBytes(4).toString('hex')

async function makeUser(label: string, firstName: string): Promise<TestUser> {
  const email = `mona-rls-${runId}-${label}@example.com`
  const password = randomBytes(18).toString('base64url')
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { first_name: firstName },
  })
  if (error || !data.user) throw error ?? new Error('createUser failed')
  const db = createClient(URL, ANON, noSession)
  const signIn = await db.auth.signInWithPassword({ email, password })
  if (signIn.error) throw signIn.error
  return { id: data.user.id, db }
}

/** One row per table, inserted by A herself. `ids` holds the primary keys. */
const ids: Record<string, string> = {}

interface TableSpec {
  table: string
  /** Primary-key filter for A's row. */
  match: () => Record<string, string>
  /** A harmless change to try as B. */
  change: Record<string, unknown>
  /** A row B tries to insert while claiming to be A. */
  forge: (aId: string) => Record<string, unknown>
}

const TABLES: TableSpec[] = [
  {
    table: 'profiles',
    match: () => ({ user_id: ids.userA! }),
    change: { first_name: 'Changed' },
    forge: (a) => ({ user_id: a }),
  },
  {
    table: 'income_sources',
    match: () => ({ id: ids.income_sources! }),
    change: { amount: 1 },
    forge: (a) => ({ user_id: a, name: 'Forged', amount: 1 }),
  },
  {
    table: 'support_receipts',
    match: () => ({ id: ids.support_receipts! }),
    change: { amount: 1 },
    forge: (a) => ({ user_id: a, income_source_id: ids.income_sources, month: '2026-12-01' }),
  },
  {
    table: 'budget_categories',
    match: () => ({ id: ids.budget_categories! }),
    change: { monthly_limit: 1 },
    forge: (a) => ({ user_id: a, name: 'Forged', bucket: 'flexible' }),
  },
  {
    table: 'financial_accounts',
    match: () => ({ id: ids.financial_accounts! }),
    change: { balance: 1 },
    forge: (a) => ({ user_id: a, name: 'Forged', account_type: 'checking' }),
  },
  {
    table: 'debts',
    match: () => ({ id: ids.debts! }),
    change: { balance: 1 },
    forge: (a) => ({ user_id: a, name: 'Forged' }),
  },
  {
    table: 'transactions',
    match: () => ({ id: ids.transactions! }),
    change: { amount: 1 },
    forge: (a) => ({ user_id: a, category_id: ids.budget_categories, amount: 1, spent_on: '2026-11-18' }),
  },
  {
    table: 'savings_goals',
    match: () => ({ id: ids.savings_goals! }),
    change: { monthly_contribution: 1 },
    forge: (a) => ({ user_id: a, title: 'Forged' }),
  },
  {
    table: 'shared_child_costs',
    match: () => ({ id: ids.shared_child_costs! }),
    change: { amount: 1 },
    forge: (a) => ({ user_id: a, name: 'Forged', amount: 1, paid_by: 'me' }),
  },
  {
    table: 'bank_connections',
    match: () => ({ id: ids.bank_connections! }),
    change: { institution: 'Changed' },
    forge: (a) => ({ user_id: a, provider: 'csv', institution: 'Forged' }),
  },
  {
    table: 'bank_items',
    match: () => ({ id: ids.bank_items! }),
    change: { status: 'skipped' },
    forge: (a) => ({ user_id: a, description: 'Forged', amount: 1, posted_on: '2026-11-18' }),
  },
  {
    table: 'bank_rules',
    match: () => ({ id: ids.bank_rules! }),
    change: { display_name: 'Changed' },
    forge: (a) => ({ user_id: a, match_text: 'forged', display_name: 'Forged', action: 'skip' }),
  },
  {
    table: 'checklist_progress',
    match: () => ({ user_id: ids.userA!, task_key: 'u1' }),
    change: { completed_at: '2020-01-01T00:00:00Z' },
    forge: (a) => ({ user_id: a, task_key: 'forged' }),
  },
  {
    table: 'chat_threads',
    match: () => ({ id: ids.chat_threads! }),
    change: { title: 'Changed' },
    forge: (a) => ({ user_id: a, title: 'Forged' }),
  },
  {
    table: 'arrangements',
    match: () => ({ id: ids.arrangements! }),
    change: { title: 'Changed' },
    forge: (a) => ({ user_id: a, title: 'Forged', payer: 'me' }),
  },
  {
    table: 'push_subscriptions',
    match: () => ({ id: ids.push_subscriptions! }),
    change: { endpoint: 'https://push.example/changed' },
    forge: (a) => ({ user_id: a, endpoint: 'https://push.example/forged', p256dh: 'x', auth: 'y' }),
  },
  {
    table: 'arrangement_payments',
    match: () => ({ id: ids.arrangement_payments! }),
    change: { paid_on: '2020-01-01' },
    forge: (a) => ({ user_id: a, arrangement_id: ids.arrangements, month: '2026-12-01' }),
  },
  {
    table: 'goal_contributions',
    match: () => ({ id: ids.goal_contributions! }),
    change: { amount: 1 },
    forge: (a) => ({ user_id: a, goal_id: ids.savings_goals, amount: 1 }),
  },
  {
    table: 'big_sums',
    match: () => ({ id: ids.big_sums! }),
    change: { amount: 1 },
    forge: (a) => ({ user_id: a, kind: 'settlement', amount: 1 }),
  },
]

async function insertAs(u: TestUser, table: string, row: Record<string, unknown>): Promise<string> {
  const { data, error } = await u.db.from(table).insert(row).select().single()
  if (error) throw new Error(`${table}: ${error.message}`)
  return (data as { id?: string }).id ?? ''
}

/** A's row as the service role sees it (bypasses RLS). */
async function adminRow(spec: TableSpec) {
  const { data, error } = await admin.from(spec.table).select('*').match(spec.match()).maybeSingle()
  if (error) throw error
  return data as Record<string, unknown> | null
}

let A: TestUser
let B: TestUser
let aDeleted = false

beforeAll(async () => {
  A = await makeUser('a', 'Ana')
  B = await makeUser('b', 'Bea')
  ids.userA = A.id

  // A fills one row in every table, as herself (user_id comes from the column default).
  ids.income_sources = await insertAs(A, 'income_sources', { name: 'Salary', amount: 2400 })
  ids.support_receipts = await insertAs(A, 'support_receipts', { income_source_id: ids.income_sources, month: '2026-11-01', status: 'partial', amount: 300, expected_amount: 600 })
  ids.budget_categories = await insertAs(A, 'budget_categories', { name: 'Groceries', bucket: 'variable', monthly_limit: 450 })
  ids.financial_accounts = await insertAs(A, 'financial_accounts', { name: 'Savings', account_type: 'savings', balance: 4500 })
  ids.debts = await insertAs(A, 'debts', { name: 'Card', balance: 1500, minimum_payment: 40 })
  ids.transactions = await insertAs(A, 'transactions', { category_id: ids.budget_categories, amount: 92, spent_on: '2026-11-02' })
  ids.savings_goals = await insertAs(A, 'savings_goals', { title: 'Emergency fund', is_emergency_fund: true, monthly_contribution: 150 })
  ids.shared_child_costs = await insertAs(A, 'shared_child_costs', { name: 'Swim', amount: 85, paid_by: 'me' })
  ids.bank_connections = await insertAs(A, 'bank_connections', { provider: 'csv', institution: 'First Harbor' })
  ids.bank_items = await insertAs(A, 'bank_items', {
    connection_id: ids.bank_connections,
    description: 'GROCER 123',
    amount: 40,
    posted_on: '2026-11-03',
    suggested_category_id: ids.budget_categories,
    transaction_id: ids.transactions,
  })
  ids.bank_rules = await insertAs(A, 'bank_rules', {
    match_text: 'grocer',
    display_name: 'Grocer',
    action: 'categorize',
    category_id: ids.budget_categories,
  })
  await insertAs(A, 'checklist_progress', { task_key: 'u1' })
  ids.chat_threads = await insertAs(A, 'chat_threads', { title: 'Hello' })
  ids.arrangements = await insertAs(A, 'arrangements', { title: 'He pays the phone', payer: 'former_partner', category_id: ids.budget_categories })
  ids.push_subscriptions = await insertAs(A, 'push_subscriptions', { endpoint: 'https://push.example/a', p256dh: 'key', auth: 'secret' })
  ids.arrangement_payments = await insertAs(A, 'arrangement_payments', { arrangement_id: ids.arrangements, month: '2026-11-01', paid_on: '2026-11-20' })
  ids.goal_contributions = await insertAs(A, 'goal_contributions', { goal_id: ids.savings_goals, amount: 50, contributed_on: '2026-11-22', source: 'sunday_leftover' })
  ids.big_sums = await insertAs(A, 'big_sums', { kind: 'settlement', amount: 25000, received_on: '2026-11-20', account_id: ids.financial_accounts, done: [{ key: 'pause:wait', amount: 0, on: '2026-11-21' }] })
})

afterAll(async () => {
  if (A && !aDeleted) await admin.auth.admin.deleteUser(A.id)
  if (B) await admin.auth.admin.deleteUser(B.id)
})

describe('sign-up', () => {
  it('creates a profile row with the first name', async () => {
    const { data } = await A.db.from('profiles').select('first_name').eq('user_id', A.id).single()
    expect(data?.first_name).toBe('Ana')
  })

  it('A can read her own rows in every table', async () => {
    for (const spec of TABLES) {
      const { data, error } = await A.db.from(spec.table).select('*').match(spec.match())
      expect(error, spec.table).toBeNull()
      expect(data, spec.table).toHaveLength(1)
    }
  })
})

describe.each(TABLES)('$table: user B', (spec) => {
  it('cannot read A’s rows', async () => {
    const byKey = await B.db.from(spec.table).select('*').match(spec.match())
    expect(byKey.error).toBeNull()
    expect(byKey.data).toEqual([])
    const all = await B.db.from(spec.table).select('user_id')
    expect(all.error).toBeNull()
    expect((all.data ?? []).every((r) => r.user_id === B.id)).toBe(true)
  })

  it('cannot change A’s rows', async () => {
    const before = await adminRow(spec)
    const { data } = await B.db.from(spec.table).update(spec.change).match(spec.match()).select()
    expect(data ?? []).toEqual([])
    expect(await adminRow(spec)).toEqual(before)
  })

  it('cannot delete A’s rows', async () => {
    const { data } = await B.db.from(spec.table).delete().match(spec.match()).select()
    expect(data ?? []).toEqual([])
    expect(await adminRow(spec)).not.toBeNull()
  })

  it('cannot insert rows as A', async () => {
    const { error } = await B.db.from(spec.table).insert(spec.forge(A.id))
    expect(error).not.toBeNull()
    const { count } = await admin.from(spec.table).select('*', { count: 'exact', head: true }).eq('user_id', A.id)
    expect(count).toBe(1)
  })

  it('cannot move her own row over to A', async () => {
    // Only meaningful where B owns a row; profiles is the one B always has.
    if (spec.table !== 'profiles') return
    const { data } = await B.db.from('profiles').update({ user_id: A.id }).eq('user_id', B.id).select()
    expect(data ?? []).toEqual([])
  })
})

describe('signed-out visitors', () => {
  it.each(TABLES.map((t) => t.table))('cannot read %s', async (table) => {
    const { data, error } = await anon.from(table).select('*').limit(1)
    // The anon role has no table access at all: either an error or nothing.
    expect(error !== null || (data ?? []).length === 0).toBe(true)
  })

  it('cannot insert anything', async () => {
    const { error } = await anon.from('income_sources').insert({ user_id: A.id, name: 'Anon', amount: 1 })
    expect(error).not.toBeNull()
  })
})

describe('B cannot point her own rows at A’s data', () => {
  it('transaction in A’s category', async () => {
    const { error } = await B.db
      .from('transactions')
      .insert({ category_id: ids.budget_categories, amount: 1, spent_on: '2026-11-18' })
    expect(error?.code).toMatch(/23503|42501/)
  })

  it('support receipt for A’s income source', async () => {
    const { error } = await B.db.from('support_receipts').insert({ income_source_id: ids.income_sources, month: '2026-12-01' })
    expect(error?.code).toMatch(/23503|42501/)
  })

  it('goal contribution to A’s goal', async () => {
    const { error } = await B.db.from('goal_contributions').insert({ goal_id: ids.savings_goals, amount: 1 })
    expect(error?.code).toMatch(/23503|42501/)
  })

  it('big sum kept in A’s account', async () => {
    const { error } = await B.db.from('big_sums').insert({ kind: 'settlement', amount: 1, account_id: ids.financial_accounts })
    expect(error?.code).toMatch(/23503|42501/)
  })

  it('rule or bank item using A’s category, connection or transaction', async () => {
    const rule = await B.db
      .from('bank_rules')
      .insert({ match_text: 'x', display_name: 'X', action: 'categorize', category_id: ids.budget_categories })
    expect(rule.error?.code).toMatch(/23503|42501/)
    for (const ref of [
      { suggested_category_id: ids.budget_categories },
      { connection_id: ids.bank_connections },
      { transaction_id: ids.transactions },
    ]) {
      const item = await B.db.from('bank_items').insert({ description: 'x', amount: 1, posted_on: '2026-11-18', ...ref })
      expect(item.error?.code, JSON.stringify(ref)).toMatch(/23503|42501/)
    }
  })

  it('arrangement linked to A’s bill or debt, or a payment mark on A’s arrangement', async () => {
    for (const ref of [{ category_id: ids.budget_categories }, { debt_id: ids.debts }]) {
      const { error } = await B.db.from('arrangements').insert({ title: 'x', payer: 'me', ...ref })
      expect(error?.code, JSON.stringify(ref)).toMatch(/23503|42501/)
    }
    const pay = await B.db.from('arrangement_payments').insert({ arrangement_id: ids.arrangements, month: '2026-12-01' })
    expect(pay.error?.code).toMatch(/23503|42501/)
  })

  it('support receipt linked to A’s bank deposit', async () => {
    const own = await insertAs(B, 'income_sources', { name: 'Support', amount: 600, is_support: true })
    const { error } = await B.db.from('support_receipts').insert({ income_source_id: own, month: '2026-10-01', bank_item_id: ids.bank_items })
    expect(error?.code).toMatch(/23503|42501/)
  })

  it('unknown ids are rejected the same way, so nothing is revealed', async () => {
    const { error } = await B.db.from('transactions').insert({ category_id: randomUUID(), amount: 1, spent_on: '2026-11-18' })
    expect(error?.code).toBe('23503')
  })
})

describe('deleting an account', () => {
  it('removes every row she had', async () => {
    const { error } = await admin.auth.admin.deleteUser(A.id)
    expect(error).toBeNull()
    aDeleted = true
    for (const spec of TABLES) {
      const { count } = await admin.from(spec.table).select('*', { count: 'exact', head: true }).eq('user_id', A.id)
      expect(count, spec.table).toBe(0)
    }
  })
})
