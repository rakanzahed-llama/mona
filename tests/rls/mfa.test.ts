/**
 * Two-step sign-in is enforced by the database: once she has a verified
 * authenticator app, a session that hasn't entered the code sees none of her data
 * and can't change anything, in every table.
 */
import { randomBytes } from 'node:crypto'
import { config } from 'dotenv'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { totp } from '../helpers/totp'

config({ path: '.env.local', quiet: true })
const URL = process.env.VITE_SUPABASE_URL ?? ''
const ANON = process.env.VITE_SUPABASE_ANON_KEY ?? ''
const noSession = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '', noSession)

const email = `mona-rls-${randomBytes(4).toString('hex')}-mfa@example.com`
const password = randomBytes(18).toString('base64url')
let userId = ''
let secret = ''
let factorId = ''

const signIn = async () => {
  const db = createClient(URL, ANON, noSession)
  const r = await db.auth.signInWithPassword({ email, password })
  if (r.error) throw r.error
  return db
}
const verify = async (db: SupabaseClient) => {
  // A code can only be used once; wait for the next 30-second window if needed.
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) })
  if (error?.message.match(/already|used/i)) {
    await new Promise((r) => setTimeout(r, 31_000))
    return db.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) })
  }
  return { error }
}

const TABLES = ['profiles', 'income_sources', 'budget_categories', 'transactions', 'checklist_progress', 'arrangements', 'ai_usage', 'plus_redemptions', 'push_subscriptions']

beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { first_name: 'Mia' } })
  if (error) throw error
  userId = data.user.id
  const db = await signIn()
  await db.from('income_sources').insert({ name: 'Salary', amount: 2000 })
  await db.from('checklist_progress').insert({ task_key: 'u1' })
  const enrolled = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'test' })
  if (enrolled.error) throw enrolled.error
  factorId = enrolled.data.id
  secret = enrolled.data.totp.secret
  const v = await verify(db)
  if (v.error) throw v.error
}, 60_000)

afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId)
})

describe('two-step sign-in', () => {
  it('without the code, she sees none of her data in any table', async () => {
    const db = await signIn()
    for (const t of TABLES) {
      const { data, error } = await db.from(t).select('*')
      expect(error, t).toBeNull()
      expect(data, t).toEqual([])
    }
    const ok = await db.rpc('mfa_ok')
    expect(ok.data).toBe(false)
  })

  it('without the code, she can’t add or change anything', async () => {
    const db = await signIn()
    expect((await db.from('income_sources').insert({ name: 'Sneaky', amount: 1 })).error).not.toBeNull()
    const upd = await db.from('profiles').update({ first_name: 'Changed' }).eq('user_id', userId).select()
    expect(upd.data ?? []).toEqual([])
    const redeem = await db.rpc('redeem_plus_code', { p_code: 'ANYTHING123' })
    expect(redeem.data).toEqual({ ok: false, reason: 'invalid' })
    const { data } = await admin.from('profiles').select('first_name').eq('user_id', userId).single()
    expect(data?.first_name).toBe('Mia')
  })

  it('with the code, everything is back', async () => {
    const db = await signIn()
    const v = await verify(db)
    expect(v.error).toBeNull()
    expect((await db.rpc('mfa_ok')).data).toBe(true)
    const income = await db.from('income_sources').select('name')
    expect(income.data).toEqual([{ name: 'Salary' }])
  }, 60_000)

  it('people without two-step sign-in are unaffected', async () => {
    const other = `mona-rls-${randomBytes(4).toString('hex')}-plain@example.com`
    const { data } = await admin.auth.admin.createUser({ email: other, password, email_confirm: true })
    try {
      const db = createClient(URL, ANON, noSession)
      await db.auth.signInWithPassword({ email: other, password })
      expect((await db.rpc('mfa_ok')).data).toBe(true)
      expect((await db.from('profiles').select('user_id')).data).toHaveLength(1)
    } finally {
      await admin.auth.admin.deleteUser(data.user!.id)
    }
  })
})
