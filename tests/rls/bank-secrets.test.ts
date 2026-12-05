/**
 * Live bank access tokens (bank_connection_secrets) are server-only: she can't read,
 * write or change them, even for her own connection. Deleting the connection deletes it.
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

let userId = ''
let db: SupabaseClient
let connectionId = ''

beforeAll(async () => {
  const email = `mona-bank-${runId}@example.com`
  const password = randomBytes(18).toString('base64url')
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error || !data.user) throw error ?? new Error('createUser failed')
  userId = data.user.id
  db = createClient(URL, ANON, noSession)
  const s = await db.auth.signInWithPassword({ email, password })
  if (s.error) throw s.error
  const conn = await db.from('bank_connections').insert({ user_id: userId, provider: 'plaid', institution: 'Test Bank', provider_ref: `item-${runId}` }).select('id').single()
  if (conn.error) throw conn.error
  connectionId = conn.data.id
  const secret = await admin.from('bank_connection_secrets').insert({ connection_id: connectionId, user_id: userId, access_token: `access-sandbox-${runId}` })
  if (secret.error) throw secret.error
})

afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId)
})

describe('bank_connection_secrets', () => {
  it('she cannot read her own access token', async () => {
    const r = await db.from('bank_connection_secrets').select('*')
    expect(r.data ?? []).toHaveLength(0)
  })

  it('she cannot write or change one', async () => {
    expect((await db.from('bank_connection_secrets').insert({ connection_id: connectionId, user_id: userId, access_token: 'forged' })).error).not.toBeNull()
    const upd = await db.from('bank_connection_secrets').update({ access_token: 'forged' }).eq('connection_id', connectionId).select()
    expect(upd.data ?? []).toHaveLength(0)
    const still = await admin.from('bank_connection_secrets').select('access_token').eq('connection_id', connectionId).single()
    expect(still.data?.access_token).toBe(`access-sandbox-${runId}`)
  })

  it('the same bank login can only be connected once', async () => {
    const dup = await db.from('bank_connections').insert({ user_id: userId, provider: 'plaid', institution: 'Test Bank', provider_ref: `item-${runId}` })
    expect(dup.error?.code).toBe('23505')
  })

  it('deleting the connection deletes its token', async () => {
    expect((await db.from('bank_connections').delete().eq('id', connectionId)).error).toBeNull()
    const gone = await admin.from('bank_connection_secrets').select('connection_id').eq('connection_id', connectionId)
    expect(gone.data ?? []).toHaveLength(0)
  })
})
