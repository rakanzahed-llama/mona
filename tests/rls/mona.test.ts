/**
 * Ask Mona's data: the usage log (read-only for users, so limits can't be reset)
 * and the thread functions (own threads only; a card can be decided only once).
 */
import { randomBytes } from 'node:crypto'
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
let threadA = ''
let usageA = ''

beforeAll(async () => {
  ;[a, b] = await Promise.all([makeUser('ma'), makeUser('mb')])
  const u = await admin.from('ai_usage').insert({ user_id: a.id, cost_usd: 0.5, status: 'done' }).select('id').single()
  if (u.error) throw u.error
  usageA = u.data.id
  const t = await a.db.from('chat_threads').insert({ title: 'Test', proposals: { p1: { id: 'p1', status: 'pending' } } }).select('id').single()
  if (t.error) throw t.error
  threadA = t.data.id
})

afterAll(async () => {
  await Promise.all([a, b].filter(Boolean).map((u) => admin.auth.admin.deleteUser(u.id)))
})

describe('ai_usage', () => {
  it('she can read her own usage, nobody else can', async () => {
    expect((await a.db.from('ai_usage').select('id')).data).toEqual([{ id: usageA }])
    expect((await b.db.from('ai_usage').select('id')).data).toEqual([])
    expect((await createClient(URL, ANON, noSession).from('ai_usage').select('id')).error).not.toBeNull()
  })

  it('she cannot add, change or delete usage, so she cannot reset her limits', async () => {
    expect((await a.db.from('ai_usage').insert({ user_id: a.id })).error).not.toBeNull()
    expect((await a.db.from('ai_usage').update({ cost_usd: 0 }).eq('id', usageA)).error).not.toBeNull()
    await a.db.from('ai_usage').delete().eq('id', usageA)
    const row = await admin.from('ai_usage').select('cost_usd').eq('id', usageA).single()
    expect(row.data?.cost_usd).toBe(0.5)
  })
})

describe('thread functions', () => {
  it('another user cannot decide her cards or overwrite her thread', async () => {
    const r = await b.db.rpc('set_proposal_status', { p_thread: threadA, p_proposal: 'p1', p_status: 'confirmed' })
    expect(r.data).toBe(false)
    const s = await b.db.rpc('save_chat_turn', { p_thread: threadA, p_messages: [], p_display: [], p_proposals: {}, p_title: 'x' })
    expect(s.error).not.toBeNull()
    const t = await admin.from('chat_threads').select('proposals').eq('id', threadA).single()
    expect(t.data?.proposals).toEqual({ p1: { id: 'p1', status: 'pending' } })
  })

  it('a card can be decided once; a confirmed one can only be marked failed', async () => {
    expect((await a.db.rpc('set_proposal_status', { p_thread: threadA, p_proposal: 'p1', p_status: 'confirmed' })).data).toBe(true)
    expect((await a.db.rpc('set_proposal_status', { p_thread: threadA, p_proposal: 'p1', p_status: 'confirmed' })).data).toBe(false)
    expect((await a.db.rpc('set_proposal_status', { p_thread: threadA, p_proposal: 'p1', p_status: 'cancelled' })).data).toBe(false)
    expect((await a.db.rpc('set_proposal_status', { p_thread: threadA, p_proposal: 'p1', p_status: 'failed' })).data).toBe(true)
    expect((await a.db.rpc('set_proposal_status', { p_thread: threadA, p_proposal: 'nope', p_status: 'confirmed' })).data).toBe(false)
    expect((await a.db.rpc('set_proposal_status', { p_thread: threadA, p_proposal: 'p1', p_status: 'pending' })).error).not.toBeNull()
  })

  it('saving a turn merges new cards and keeps decided ones', async () => {
    const r = await a.db.rpc('save_chat_turn', { p_thread: threadA, p_messages: [{ role: 'user', content: 'hi' }], p_display: [{ kind: 'user', text: 'hi' }], p_proposals: { p2: { id: 'p2', status: 'pending' } }, p_title: 'hi' })
    expect(r.error).toBeNull()
    const t = await a.db.from('chat_threads').select('proposals, messages, title').eq('id', threadA).single()
    expect(t.data).toEqual({ proposals: { p1: { id: 'p1', status: 'failed' }, p2: { id: 'p2', status: 'pending' } }, messages: [{ role: 'user', content: 'hi' }], title: 'Test' })
  })

  it('signed-out visitors cannot call either function', async () => {
    const anon = createClient(URL, ANON, noSession)
    expect((await anon.rpc('set_proposal_status', { p_thread: threadA, p_proposal: 'p1', p_status: 'confirmed' })).error).not.toBeNull()
    expect((await anon.rpc('save_chat_turn', { p_thread: threadA, p_messages: [], p_display: [], p_proposals: {}, p_title: 'x' })).error).not.toBeNull()
  })
})
