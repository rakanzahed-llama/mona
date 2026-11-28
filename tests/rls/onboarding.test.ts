/**
 * complete_onboarding() saves her plan in one go. These checks prove it only
 * ever writes the caller's own rows, can't run twice, and needs a signed-in user.
 */
import { randomBytes } from 'node:crypto'
import { config } from 'dotenv'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Answers, onboardingRows } from '../../src/lib/onboarding'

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
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { first_name: label } })
  if (error || !data.user) throw error ?? new Error('createUser failed')
  const db = createClient(URL, ANON, noSession)
  const s = await db.auth.signInWithPassword({ email, password })
  if (s.error) throw s.error
  return { id: data.user.id, db }
}

const answers = Answers.parse({
  firstName: 'Cara',
  situation: 'divorced',
  involvement: 'shared',
  sharesChildCosts: false,
  childSharePct: 50,
  pay: 3000,
  support: null,
  rent: 1000,
  utilities: 100,
  insurance: 0,
  phone: 50,
  groceries: 400,
  transport: 150,
  accounts: [{ name: 'Savings', type: 'savings', balance: 1000, owner: 'mine' }],
  debts: [{ name: 'Card', balance: 500, rate: 20, minimum: 25, owner: 'mine' }],
  emergencyMonthly: 100,
  goal: null,
})

let c: { id: string; db: SupabaseClient }
let d: { id: string; db: SupabaseClient }

beforeAll(async () => {
  ;[c, d] = await Promise.all([makeUser('c'), makeUser('d')])
})

afterAll(async () => {
  await Promise.all([c, d].filter(Boolean).map((u) => admin.auth.admin.deleteUser(u.id)))
})

describe('complete_onboarding', () => {
  it('signed-out visitors cannot call it', async () => {
    const anon = createClient(URL, ANON, noSession)
    const { error } = await anon.rpc('complete_onboarding', onboardingRows(answers))
    expect(error).not.toBeNull()
  })

  it('saves the whole plan as her own rows, ignoring any user_id smuggled in', async () => {
    const rows = onboardingRows(answers)
    const sneaky = { ...rows, p_income: rows.p_income.map((r) => ({ ...r, user_id: d.id })) }
    const { error } = await c.db.rpc('complete_onboarding', sneaky)
    expect(error).toBeNull()

    const profile = await c.db.from('profiles').select('first_name, situation, onboarded_at').single()
    expect(profile.data).toMatchObject({ first_name: 'Cara', situation: 'divorced' })
    expect(profile.data?.onboarded_at).not.toBeNull()

    const income = await admin.from('income_sources').select('user_id').in('user_id', [c.id, d.id])
    expect(income.data?.map((r) => r.user_id)).toEqual([c.id])

    const cats = await c.db.from('budget_categories').select('name, monthly_limit, system_key')
    expect(cats.data?.find((x) => x.system_key === 'debt_minimums')?.monthly_limit).toBe(25)
    // 3000 - (1000 + 100 + 50 + 25 + 400 + 150) - 100 = 1175 split into flexible categories
    const flex = await c.db.from('budget_categories').select('monthly_limit').eq('bucket', 'flexible')
    expect(flex.data?.reduce((t, x) => t + x.monthly_limit, 0)).toBe(1175)
  })

  it('cannot run twice', async () => {
    const { error } = await c.db.rpc('complete_onboarding', onboardingRows(answers))
    expect(error?.code).toBe('P0001')
    const income = await c.db.from('income_sources').select('id')
    expect(income.data).toHaveLength(1)
  })

  it('another user sees none of it and her own profile is untouched', async () => {
    for (const t of ['income_sources', 'budget_categories', 'financial_accounts', 'debts', 'savings_goals'] as const) {
      const { data } = await d.db.from(t).select('id')
      expect(data, t).toEqual([])
    }
    const p = await d.db.from('profiles').select('first_name, onboarded_at').single()
    expect(p.data).toEqual({ first_name: 'd', onboarded_at: null })
  })
})
