import { randomBytes } from 'node:crypto'
import { config } from 'dotenv'
import { createClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'
import { Answers, onboardingRows } from '../src/lib/onboarding'

config({ path: '.env.local', quiet: true })
const URL = process.env.VITE_SUPABASE_URL ?? ''
const noSession = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '', noSession)
const SHOTS = process.env.MONA_SHOTS

test.describe.configure({ mode: 'serial' })

test.describe('emergency fund target and Ask Mona history', () => {
  let userId = ''
  const email = `mona-e2e-${randomBytes(4).toString('hex')}@example.com`
  const password = randomBytes(18).toString('base64url')

  test.beforeAll(async () => {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { first_name: 'Eve' } })
    if (error) throw error
    userId = data.user.id
    const db = createClient(URL, process.env.VITE_SUPABASE_ANON_KEY ?? '', noSession)
    await db.auth.signInWithPassword({ email, password })
    // Essentials 2,800 -> automatic target 8,400.
    const answers = Answers.parse({
      firstName: 'Eve',
      situation: 'divorced',
      involvement: 'shared',
      sharesChildCosts: false,
      childSharePct: 50,
      pay: 4000,
      support: null,
      rent: 2000,
      utilities: 200,
      insurance: 0,
      phone: 0,
      groceries: 450,
      transport: 150,
      accounts: [{ name: 'Savings', type: 'savings', balance: 1000, owner: 'mine' }],
      debts: [],
      emergencyMonthly: 200,
      goal: null,
    })
    const r = await db.rpc('complete_onboarding', onboardingRows(answers))
    if (r.error) throw r.error
    // Two saved conversations, written directly (no AI call needed).
    const older = new Date(Date.now() - 86_400_000).toISOString()
    const threads = await admin.from('chat_threads').insert([
      { user_id: userId, title: 'Groceries question', display: [{ kind: 'user', text: 'How are groceries going?' }, { kind: 'assistant', text: 'You have **$300** left for groceries.' }], updated_at: older },
      { user_id: userId, title: 'Bills this week', display: [{ kind: 'user', text: 'What bills are due?' }, { kind: 'assistant', text: 'Rent is due on the **1st**.' }], updated_at: new Date().toISOString() },
    ])
    if (threads.error) throw threads.error
  })

  test.afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId)
  })

  async function signIn(page: Page) {
    await page.goto('/login')
    await page.locator('html[data-ready]').waitFor({ state: 'attached' })
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Good to see you')
  }

  test('she can set her own emergency fund target, and go back to automatic', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'One run is enough for saved data')
    await signIn(page)
    await page.goto('/goals')
    await page.locator('html[data-ready]').waitFor({ state: 'attached' })
    await expect(page.getByText('of $8,400')).toBeVisible()

    await page.getByRole('button', { name: 'Edit' }).first().click()
    await expect(page.getByText('Leave blank to use 3 months of essentials ($8,400)')).toBeVisible()
    await page.getByLabel('Your target').fill('5000')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('of $5,000')).toBeVisible()
    await expect(page.getByText(/You set this target yourself/)).toBeVisible()
    // 4,000 left at 200 a month: 20 months.
    await expect(page.getByText('20 months')).toBeVisible()
    await page.reload()
    await expect(page.getByText('of $5,000')).toBeVisible()

    await page.getByRole('button', { name: 'Edit' }).first().click()
    await page.getByLabel('Your target').fill('')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('of $8,400')).toBeVisible()
  })

  test('past conversations can be reopened and deleted', async ({ page }, info) => {
    await signIn(page)
    await page.goto('/mona')
    await page.locator('html[data-ready]').waitFor({ state: 'attached' })
    // Each sign-in starts a fresh conversation; earlier ones wait under Past conversations.
    await expect(page.getByText(/I can check your numbers/)).toBeVisible()
    await expect(page.getByText('Rent is due on the')).toHaveCount(0)

    await page.getByRole('button', { name: 'Past conversations' }).click()
    const sheet = page.getByRole('dialog', { name: 'Past conversations' })
    await expect(sheet.getByText('Bills this week')).toBeVisible()
    await expect(sheet.getByText('open now')).toHaveCount(0)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${info.project.name}-mona-history.png` })
    await sheet.getByText('Groceries question').click()
    await expect(sheet).toBeHidden()
    await expect(page.getByText('left for groceries')).toBeVisible()

    // It stays open through a refresh and a trip to another page in the same sitting.
    await page.reload()
    await expect(page.getByText('left for groceries')).toBeVisible()
    await page.goto('/home')
    await page.locator('html[data-ready]').waitFor({ state: 'attached' })
    await page.goto('/mona')
    await page.locator('html[data-ready]').waitFor({ state: 'attached' })
    await expect(page.getByText('left for groceries')).toBeVisible()
    await page.getByRole('button', { name: 'Past conversations' }).click()
    await expect(sheet.getByText('open now')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()

    if (info.project.name !== 'desktop') return
    await page.getByRole('button', { name: 'Past conversations' }).click()
    await sheet.getByRole('button', { name: 'Delete conversation: Groceries question' }).click()
    await sheet.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(sheet.getByText('Groceries question')).toHaveCount(0)
    await expect(page.getByRole('status')).toContainText('Conversation deleted')
    const left = await admin.from('chat_threads').select('title').eq('user_id', userId)
    expect(left.data).toEqual([{ title: 'Bills this week' }])
  })
})
