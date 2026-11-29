/**
 * The example household for demo mode ("Sarah"), matching the prototype, built
 * around today's date so the month always looks current. Lives only in memory.
 */
import { daysInMonth, monthStart, type IsoDate } from '../finance'
import type { HouseholdData, Row } from '../household-data'

export const DEMO_USER_ID = 'demo'
/** Checklist tasks Sarah has already done. */
export const DEMO_CHECKLIST_DONE = ['u1', 'u2', 'u4', 't1']

/** Fixed, valid UUIDs, so demo ids pass the same checks as real ones. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const CATS: [string, string, Row<'budget_categories'>['bucket'], number, number | null, Row<'budget_categories'>['owner'], number | null][] = [
  ['rent', 'Rent', 'fixed', 900, 1, 'mine', null],
  ['util', 'Utilities', 'fixed', 140, 12, 'mine', null],
  ['ins', 'Insurance', 'fixed', 120, 15, 'mine', null],
  ['phone', 'Phone & subscriptions', 'fixed', 80, 20, 'joint', 50],
  ['car', 'Car loan payment', 'fixed', 120, 8, 'mine', null],
  ['card', 'Credit card minimum', 'fixed', 40, 22, 'mine', null],
  ['groc', 'Groceries', 'variable', 450, null, 'mine', null],
  ['trans', 'Transport', 'variable', 200, null, 'mine', null],
  ['dine', 'Dining out', 'flexible', 180, null, 'mine', null],
  ['kids', "Kids' activities", 'flexible', 150, null, 'mine', null],
  ['cloth', 'Clothing', 'flexible', 120, null, 'mine', null],
  ['care', 'Personal care', 'flexible', 100, null, 'mine', null],
  ['other', 'Gifts & other', 'flexible', 150, null, 'mine', null],
]

/** Spending spread through the month: [category, share of the month, amount, note]. */
const SEED_TX: [string, number, number, string][] = [
  ['groc', 0.05, 92, 'Weekly shop'],
  ['trans', 0.1, 60, 'Transit pass'],
  ['kids', 0.08, 85, 'Swim lessons'],
  ['dine', 0.2, 34, 'Lunch with Maya'],
  ['groc', 0.25, 104, 'Weekly shop'],
  ['other', 0.3, 25, 'Birthday card & gift wrap'],
  ['cloth', 0.35, 64, 'School shoes'],
  ['trans', 0.4, 45, 'Gas'],
  ['groc', 0.45, 88, 'Weekly shop'],
  ['dine', 0.5, 48, 'Pizza night'],
  ['care', 0.55, 38, 'Haircut'],
  ['kids', 0.6, 30, 'Art club'],
  ['groc', 0.65, 96, 'Weekly shop'],
  ['trans', 0.7, 40, 'Gas'],
  ['dine', 0.75, 62, 'Dinner out'],
  ['other', 0.8, 45, 'Teacher gift'],
  ['groc', 0.85, 40, 'Top-up shop'],
]

export function buildDemoHousehold(today: IsoDate): HouseholdData {
  const U = DEMO_USER_ID
  const first = monthStart(today)
  const day = Number(today.slice(8, 10))
  const dim = daysInMonth(today)
  const onDay = (d: number) => `${first.slice(0, 8)}${String(d).padStart(2, '0')}`
  const created = `${first}T00:00:00.000Z`
  const catId = new Map(CATS.map(([key], i) => [key, id(100 + i)]))

  const categories: Row<'budget_categories'>[] = CATS.map(([key, name, bucket, limit, due, owner, split], i) => ({
    id: catId.get(key)!,
    user_id: U,
    name,
    bucket,
    monthly_limit: limit,
    due_day: due,
    owner,
    split_pct: split,
    sort_order: i,
    archived: false,
    system_key: null,
    created_at: created,
  }))

  const transactions: Row<'transactions'>[] = []
  let n = 200
  for (const [key, , bucket, limit, due] of CATS)
    if (bucket === 'fixed' && due && due <= day)
      transactions.push({ id: id(n++), user_id: U, category_id: catId.get(key)!, amount: limit, spent_on: onDay(due), note: 'Paid automatically', payment_method: null, source: 'manual', created_at: created })
  for (const [key, share, amount, note] of SEED_TX) {
    const d = Math.max(1, Math.round(share * dim))
    if (d <= day) transactions.push({ id: id(n++), user_id: U, category_id: catId.get(key)!, amount, spent_on: onDay(d), note, payment_method: null, source: 'manual', created_at: `${onDay(d)}T12:00:00.000Z` })
  }
  transactions.sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at))

  return {
    month: first,
    profile: {
      user_id: U,
      first_name: 'Sarah',
      situation: 'separated',
      involvement: 'partner',
      shares_child_costs: true,
      child_cost_share_pct: 50,
      auto_include_known_vendors: false,
      discreet_mode: false,
      created_at: created,
      onboarded_at: created,
    },
    income: [
      { id: id(1), user_id: U, name: 'Salary, Riverside Clinic', amount: 2400, frequency: 'monthly', pay_day: 1, owner: 'mine', is_support: false, created_at: created },
      { id: id(2), user_id: U, name: 'Child support', amount: 600, frequency: 'monthly', pay_day: 5, owner: 'former_partner', is_support: true, created_at: created },
    ],
    categories,
    accounts: [
      { id: id(10), user_id: U, name: 'Everyday checking', institution: 'First Harbor Bank', account_type: 'checking', balance: 2200, owner: 'mine', updated_at: created },
      { id: id(11), user_id: U, name: 'Emergency savings', institution: 'First Harbor Bank', account_type: 'savings', balance: 4500, owner: 'mine', updated_at: created },
      { id: id(12), user_id: U, name: 'Retirement (IRA)', institution: 'Meridian Invest', account_type: 'retirement', balance: 4000, owner: 'mine', updated_at: created },
      { id: id(13), user_id: U, name: 'Joint savings', institution: 'Coastline Credit Union', account_type: 'savings', balance: 4000, owner: 'joint', updated_at: created },
    ],
    debts: [
      { id: id(20), user_id: U, name: 'Credit card', lender: 'First Harbor Visa', balance: 1500, interest_rate: 22.9, minimum_payment: 40, owner: 'mine', note: null, updated_at: created },
      { id: id(21), user_id: U, name: 'Car loan', lender: 'AutoLend', balance: 2000, interest_rate: 6.4, minimum_payment: 120, owner: 'mine', note: null, updated_at: created },
      { id: id(22), user_id: U, name: 'Joint credit card', lender: 'Coastline Mastercard', balance: 1200, interest_rate: 19.9, minimum_payment: 35, owner: 'joint', note: 'Former partner currently pays the minimum', updated_at: created },
    ],
    transactions,
    goals: [
      { id: id(30), user_id: U, title: 'Emergency fund', is_emergency_fund: true, target_amount: null, current_amount: 0, monthly_contribution: 150, created_at: created },
      { id: id(31), user_id: U, title: 'Kids summer camp', is_emergency_fund: false, target_amount: 1200, current_amount: 300, monthly_contribution: 100, created_at: created },
    ],
    childCosts: [
      { id: id(40), user_id: U, name: 'Swim lessons', amount: 85, her_share_pct: 50, paid_by: 'me', incurred_on: first, settled: false },
      { id: id(41), user_id: U, name: 'School supplies', amount: 40, her_share_pct: 50, paid_by: 'former_partner', incurred_on: first, settled: true },
    ],
    receipts: [],
    bankItems: [],
    bankRules: [],
    reviewCount: 0,
  }
}
