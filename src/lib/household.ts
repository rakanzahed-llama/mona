/**
 * Her household data: one cached query for everything the core pages need, and
 * one mutation path that updates the cache straight away (optimistic), saves to
 * Supabase, rolls back on failure and can undo.
 *
 * Money figures are never computed here: `toHousehold` hands rows to finance.ts.
 */
import { useCallback } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { minimumDebtPayments, monthEnd, monthStart, type Household, type IsoDate } from './finance'
import { todayIso } from './dates'
import { getBrowserSupabase, type Supabase } from './supabase/client'
import type { Database } from './supabase/database.types'
import { useToast } from '~/components/Toast'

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
const TABLE = {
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
type ListRow<K extends ListKey> = HouseholdData[K][number]

export const householdKey = (userId: string) => ['household', userId] as const

function must<D>(res: { data: D | null; error: { message: string; code?: string } | null }): D {
  if (res.error || res.data === null) throw Object.assign(new Error(res.error?.message ?? 'No data'), { code: res.error?.code })
  return res.data
}

/** For writes, which return no rows. */
function check(res: { error: { message: string; code?: string } | null }): void {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code })
}

async function fetchHousehold(db: Supabase, userId: string): Promise<HouseholdData> {
  const today = todayIso()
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

export function useUserId(): string {
  return useRouteContext({ from: '/_app' }).user.id
}

export function useHousehold() {
  const userId = useUserId()
  return useQuery({ queryKey: householdKey(userId), queryFn: () => fetchHousehold(getBrowserSupabase(), userId) })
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

// ---------------------------------------------------------------- operations

export type Op =
  | { [K in ListKey]: { kind: 'insert'; list: K; row: Partial<ListRow<K>> & { id: string } } }[ListKey]
  | { [K in ListKey]: { kind: 'update'; list: K; id: string; patch: Partial<ListRow<K>> } }[ListKey]
  | { kind: 'delete'; list: ListKey; id: string }
  /** Insert-or-replace whole rows, in one request. */
  | { [K in ListKey]: { kind: 'put'; list: K; rows: (Partial<ListRow<K>> & { id: string })[] } }[ListKey]
  /** Delete several rows in one request. */
  | { kind: 'remove'; list: ListKey; ids: string[] }
  | { kind: 'profile'; patch: Partial<Row<'profiles'>> }

const nowIso = () => new Date().toISOString()

/** Column defaults, so an optimistic row looks like the one the database will return. */
function withDefaults(list: ListKey, userId: string, row: Record<string, unknown>): Record<string, unknown> {
  const base: Record<ListKey, Record<string, unknown>> = {
    income: { frequency: 'monthly', pay_day: 1, owner: 'mine', is_support: false, created_at: nowIso() },
    categories: { monthly_limit: 0, due_day: null, owner: 'mine', split_pct: null, sort_order: 0, archived: false, system_key: null, created_at: nowIso() },
    accounts: { institution: null, balance: 0, owner: 'mine', updated_at: nowIso() },
    debts: { lender: null, balance: 0, interest_rate: null, minimum_payment: 0, owner: 'mine', note: null, updated_at: nowIso() },
    transactions: { note: null, payment_method: null, source: 'manual', created_at: nowIso() },
    goals: { is_emergency_fund: false, target_amount: null, current_amount: 0, monthly_contribution: 0, created_at: nowIso() },
    childCosts: { her_share_pct: 50, settled: false },
    receipts: { received_on: null, amount: null },
    bankItems: {
      connection_id: null,
      external_id: null,
      account_name: null,
      status: 'review',
      suggested_category_id: null,
      suggest_skip: false,
      reason: null,
      skipped_by_rule: false,
      auto_included: false,
      transaction_id: null,
      created_at: nowIso(),
    },
    bankRules: { category_id: null, learned: false, created_at: nowIso() },
  }
  return { ...base[list], ...row, user_id: userId }
}

function sortTransactions(rows: Row<'transactions'>[]) {
  return [...rows].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at))
}

export function applyOps(d: HouseholdData, ops: readonly Op[], userId: string): HouseholdData {
  let next = { ...d }
  for (const op of ops) {
    if (op.kind === 'profile') {
      next = { ...next, profile: { ...next.profile, ...op.patch } }
      continue
    }
    const rows = next[op.list] as unknown as Record<string, unknown>[]
    let out: Record<string, unknown>[]
    if (op.kind === 'insert') out = [...rows, withDefaults(op.list, userId, op.row)]
    else if (op.kind === 'update') out = rows.map((r) => (r.id === op.id ? { ...r, ...op.patch } : r))
    else if (op.kind === 'put') {
      const byId = new Map(op.rows.map((r) => [r.id, r as Record<string, unknown>]))
      out = rows.map((r) => (byId.has(r.id as string) ? { ...r, ...byId.get(r.id as string) } : r))
      const known = new Set(rows.map((r) => r.id))
      for (const r of op.rows) if (!known.has(r.id)) out.push(withDefaults(op.list, userId, r as Record<string, unknown>))
    } else if (op.kind === 'remove') {
      const ids = new Set(op.ids)
      out = rows.filter((r) => !ids.has(r.id as string))
    } else out = rows.filter((r) => r.id !== op.id)
    if (op.list === 'categories') out = out.filter((r) => !r.archived)
    if (op.list === 'transactions') out = sortTransactions(out as unknown as Row<'transactions'>[]) as unknown as Record<string, unknown>[]
    next = { ...next, [op.list]: out }
  }
  return { ...next, reviewCount: next.bankItems.filter((i) => i.status === 'review').length }
}

const strip = (row: Record<string, unknown>) => {
  const r = { ...row }
  delete r.user_id
  return r
}

/** The ops that put things back the way they were before `ops`. */
export function invertOps(before: HouseholdData, ops: readonly Op[]): Op[] {
  const undo: Op[] = []
  for (const op of ops) {
    if (op.kind === 'profile') {
      const prev = Object.fromEntries(Object.keys(op.patch).map((k) => [k, before.profile[k as keyof Row<'profiles'>]]))
      undo.unshift({ kind: 'profile', patch: prev })
      continue
    }
    const list = before[op.list] as unknown as Record<string, unknown>[]
    if (op.kind === 'put') {
      const olds = op.rows.map((r) => list.find((x) => x.id === r.id)).filter((x): x is Record<string, unknown> => !!x)
      const fresh = op.rows.filter((r) => !list.some((x) => x.id === r.id)).map((r) => r.id)
      if (fresh.length) undo.unshift({ kind: 'remove', list: op.list, ids: fresh })
      if (olds.length) undo.unshift({ kind: 'put', list: op.list, rows: olds.map(strip) as never })
      continue
    }
    if (op.kind === 'remove') {
      const olds = list.filter((x) => op.ids.includes(x.id as string))
      if (olds.length) undo.unshift({ kind: 'put', list: op.list, rows: olds.map(strip) as never })
      continue
    }
    const old = list.find((r) => r.id === (op.kind === 'insert' ? op.row.id : op.id))
    if (op.kind === 'insert') undo.unshift({ kind: 'delete', list: op.list, id: op.row.id })
    else if (op.kind === 'delete' && old) {
      const row = { ...old }
      delete row.user_id
      undo.unshift({ kind: 'insert', list: op.list, row: row as never })
    } else if (op.kind === 'update' && old) {
      const prev = Object.fromEntries(Object.keys(op.patch).map((k) => [k, old[k]]))
      undo.unshift({ kind: 'update', list: op.list, id: op.id, patch: prev as never })
    }
  }
  return undo
}

async function runOp(db: Supabase, op: Op, userId: string): Promise<void> {
  if (op.kind === 'profile') {
    check(await db.from('profiles').update(op.patch).eq('user_id', userId))
    return
  }
  const table = TABLE[op.list]
  if (op.kind === 'insert') {
    check(await db.from(table).insert(op.row as never))
  } else if (op.kind === 'update') {
    check(await db.from(table).update(op.patch as never).eq('id', op.id))
  } else if (op.kind === 'put') {
    if (op.rows.length) check(await db.from(table).upsert(op.rows as never))
  } else if (op.kind === 'remove') {
    if (op.ids.length) check(await db.from(table).delete().in('id', op.ids))
  } else {
    const res = await db.from(table).delete().eq('id', op.id)
    // A category with spending from earlier months can't be deleted; hide it instead.
    if (res.error?.code === '23503' && op.list === 'categories') {
      check(await db.from('budget_categories').update({ archived: true }).eq('id', op.id))
      return
    }
    check(res)
  }
}

/**
 * Keeps "Minimum debt payments" equal to the minimums on her own debts (onboarding step 8),
 * after a change to her debts. Returns the extra ops, worked out from the state after `ops`.
 */
export function debtMinimumOps(after: HouseholdData): Op[] {
  const total = minimumDebtPayments(toHousehold(after).debts)
  const existing = after.categories.find((c) => c.system_key === 'debt_minimums')
  if (existing) return existing.monthly_limit === total ? [] : [{ kind: 'update', list: 'categories', id: existing.id, patch: { monthly_limit: total } }]
  if (total <= 0) return []
  return [
    {
      kind: 'insert',
      list: 'categories',
      row: { id: crypto.randomUUID(), name: 'Minimum debt payments', bucket: 'fixed', monthly_limit: total, due_day: 22, owner: 'mine', system_key: 'debt_minimums', sort_order: 0 },
    },
  ]
}

export interface ChangeOptions {
  /** Shown straight away. */
  message?: string
  /** Offer Undo on the toast (default true when there's a message). */
  undoable?: boolean
}

/** One mutation for every change on the core pages. */
export function useChange() {
  const userId = useUserId()
  const qc = useQueryClient()
  const toast = useToast()
  const key = householdKey(userId)

  const m = useMutation({
    // Changes save one at a time, in order, so a quick Undo can't overtake the change it undoes.
    scope: { id: `household-${userId}` },
    mutationFn: async ({ ops }: { ops: Op[]; options?: ChangeOptions }) => {
      const db = getBrowserSupabase()
      for (const op of ops) await runOp(db, op, userId)
    },
    onMutate: async ({ ops, options }) => {
      await qc.cancelQueries({ queryKey: key })
      const before = qc.getQueryData<HouseholdData>(key)
      if (before) qc.setQueryData(key, applyOps(before, ops, userId))
      if (options?.message) {
        const undo = before && options.undoable !== false ? invertOps(before, ops) : null
        toast.show(options.message, undo?.length ? () => m.mutate({ ops: undo }) : undefined)
      }
      return { before }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(key, ctx.before)
      toast.show('That didn’t save. Please try again.')
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })

  const { mutate } = m
  /** Apply ops. Changes to debts also keep the minimum-payments bill in step. */
  const change = useCallback(
    (ops: Op[], options?: ChangeOptions) => {
      const before = qc.getQueryData<HouseholdData>(householdKey(userId))
      const all = before && ops.some((o) => o.kind !== 'profile' && o.list === 'debts') ? [...ops, ...debtMinimumOps(applyOps(before, ops, userId))] : ops
      mutate({ ops: all, options })
    },
    [qc, userId, mutate],
  )
  return { pending: m.isPending, change }
}

export function clearHousehold(qc: QueryClient) {
  qc.removeQueries({ queryKey: ['household'] })
}
