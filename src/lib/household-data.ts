/**
 * Her household data, as loaded from Supabase, and the mapping to finance.ts.
 * No React here, so the server (Ask Mona's tools) can use it too.
 */
import { monthEnd, monthStart, type Household, type IsoDate } from './finance'
import { todayIso } from './dates'
import type { Supabase } from './supabase/client'
import type { Database } from './supabase/database.types'

type T = Database['public']['Tables']
export type Row<K extends keyof T> = T[K]['Row']

export interface HouseholdData {
  month: IsoDate
  profile: Row<'profiles'>
  income: Row<'income_sources'>[]
  categories: Row<'budget_categories'>[]
  accounts: Row<'financial_accounts'>[]
  debts: Row<'debts'>[]
  transactions: Row<'transactions'>[]
  goals: Row<'savings_goals'>[]
  childCosts: Row<'shared_child_costs'>[]
  receipts: Row<'support_receipts'>[]
  /** This month's bank items, plus anything older still waiting for review. */
  bankItems: Row<'bank_items'>[]
  bankRules: Row<'bank_rules'>[]
  reviewCount: number
}

/** The lists the mutation path can change, and the table each lives in. */
export const TABLE = {
  income: 'income_sources',
  categories: 'budget_categories',
  accounts: 'financial_accounts',
  debts: 'debts',
  transactions: 'transactions',
  goals: 'savings_goals',
  childCosts: 'shared_child_costs',
  receipts: 'support_receipts',
  bankItems: 'bank_items',
  bankRules: 'bank_rules',
} as const
export type ListKey = keyof typeof TABLE
export type ListRow<K extends ListKey> = HouseholdData[K][number]

export const householdKey = (userId: string) => ['household', userId] as const

export function must<D>(res: { data: D | null; error: { message: string; code?: string } | null }): D {
  if (res.error || res.data === null) throw Object.assign(new Error(res.error?.message ?? 'No data'), { code: res.error?.code })
  return res.data
}

/** For writes, which return no rows. */
export function check(res: { error: { message: string; code?: string } | null }): void {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code })
}

export async function fetchHousehold(db: Supabase, userId: string, today: IsoDate = todayIso()): Promise<HouseholdData> {
  const month = monthStart(today)
  const [profile, income, categories, accounts, debts, transactions, goals, childCosts, receipts, bankItems, bankRules] = await Promise.all([
    db.from('profiles').select('*').eq('user_id', userId).single(),
    db.from('income_sources').select('*').order('created_at'),
    db.from('budget_categories').select('*').eq('archived', false).order('sort_order').order('created_at'),
    db.from('financial_accounts').select('*').order('updated_at'),
    db.from('debts').select('*').order('updated_at'),
    db.from('transactions').select('*').gte('spent_on', month).lte('spent_on', monthEnd(today)).order('spent_on', { ascending: false }).order('created_at', { ascending: false }),
    db.from('savings_goals').select('*').order('created_at'),
    db.from('shared_child_costs').select('*').order('incurred_on', { ascending: false }),
    db.from('support_receipts').select('*').eq('month', month),
    db.from('bank_items').select('*').or(`posted_on.gte.${month},status.eq.review`).order('posted_on', { ascending: false }).order('created_at'),
    db.from('bank_rules').select('*').order('created_at'),
  ])
  const items = must(bankItems)
  return {
    month,
    profile: must(profile),
    income: must(income),
    categories: must(categories),
    accounts: must(accounts),
    debts: must(debts),
    transactions: must(transactions),
    goals: must(goals),
    childCosts: must(childCosts),
    receipts: must(receipts),
    bankItems: items,
    bankRules: must(bankRules),
    reviewCount: items.filter((i) => i.status === 'review').length,
  }
}

/** Rows -> the shapes finance.ts works with. */
export function toHousehold(d: HouseholdData): Household {
  return {
    income: d.income.map((i) => ({ id: i.id, name: i.name, amount: i.amount, owner: i.owner, payDay: i.pay_day, isSupport: i.is_support })),
    categories: d.categories.map((c) => ({ id: c.id, name: c.name, bucket: c.bucket, monthlyLimit: c.monthly_limit, dueDay: c.due_day, owner: c.owner, splitPct: c.split_pct })),
    accounts: d.accounts.map((a) => ({ id: a.id, name: a.name, type: a.account_type as Household['accounts'][number]['type'], balance: a.balance, owner: a.owner })),
    debts: d.debts.map((x) => ({ id: x.id, name: x.name, balance: x.balance, minimumPayment: x.minimum_payment, owner: x.owner, interestRate: x.interest_rate })),
    goals: d.goals.map((g) => ({ id: g.id, title: g.title, isEmergencyFund: g.is_emergency_fund, targetAmount: g.target_amount, currentAmount: g.current_amount, monthlyContribution: g.monthly_contribution })),
    transactions: d.transactions.map((t) => ({ id: t.id, categoryId: t.category_id, amount: t.amount, spentOn: t.spent_on })),
  }
}

