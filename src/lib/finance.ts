/**
 * Mona's financial model: the single source of truth for every money figure.
 *
 * Pure functions only. No I/O, no clocks (callers pass `today`), no UI.
 * The UI, Ask Mona's tools and exports all call this module.
 * See CLAUDE.md "Financial model" for the rules implemented here.
 *
 * Money is accepted and returned in dollars, but summed internally in whole
 * cents so 0.1 + 0.2 is exactly 0.3. Dates are ISO `YYYY-MM-DD` strings.
 */

// ---------------------------------------------------------------- types

export type Owner = 'mine' | 'joint' | 'former_partner'
export type Bucket = 'fixed' | 'variable' | 'flexible'
export type AccountType = 'checking' | 'savings' | 'retirement' | 'investment' | 'property' | 'other'
export type IsoDate = string

export interface Category {
  id: string
  name: string
  bucket: Bucket
  /** Her share of the monthly amount. For a joint bill this is already her share (rule 10). */
  monthlyLimit: number
  /** Fixed bills only. */
  dueDay?: number | null
  owner: Owner
  /** Display only. Never used in sums (rule 10). */
  splitPct?: number | null
}

export interface IncomeSource {
  id: string
  name: string
  /** Monthly amount. */
  amount: number
  owner: Owner
  payDay?: number
  isSupport?: boolean
}

export interface Account {
  id: string
  name: string
  type: AccountType
  balance: number
  owner: Owner
}

export interface Debt {
  id: string
  name: string
  balance: number
  minimumPayment: number
  owner: Owner
  interestRate?: number | null
}

export interface Transaction {
  id: string
  categoryId: string
  amount: number
  spentOn: IsoDate
}

export interface SavingsGoal {
  id: string
  title: string
  isEmergencyFund: boolean
  /** Null for the emergency fund: its target is computed (rule 9). */
  targetAmount: number | null
  currentAmount: number
  monthlyContribution: number
}

export interface Household {
  income: IncomeSource[]
  categories: Category[]
  accounts: Account[]
  debts: Debt[]
  goals: SavingsGoal[]
  transactions: Transaction[]
}

// ---------------------------------------------------------------- money helpers

const toCents = (dollars: number): number => Math.round(dollars * 100)
const fromCents = (cents: number): number => cents / 100

/** Round to whole cents. */
export function roundMoney(dollars: number): number {
  return fromCents(toCents(dollars))
}

/** Exact sum of dollar amounts (summed in cents). */
export function sumMoney(amounts: readonly number[]): number {
  let cents = 0
  for (const a of amounts) cents += toCents(a)
  return fromCents(cents)
}

const sumBy = <T>(items: readonly T[], pick: (item: T) => number): number => sumMoney(items.map(pick))

// ---------------------------------------------------------------- date helpers

interface Ymd {
  y: number
  m: number // 1-12
  d: number
}

function parseIso(iso: IsoDate): Ymd {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) throw new RangeError(`Expected a YYYY-MM-DD date, got "${iso}"`)
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) }
}

function toIso({ y, m, d }: Ymd): IsoDate {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function utc(iso: IsoDate): Date {
  const { y, m, d } = parseIso(iso)
  return new Date(Date.UTC(y, m - 1, d))
}

export function daysInMonth(today: IsoDate): number {
  const { y, m } = parseIso(today)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function monthStart(today: IsoDate): IsoDate {
  const { y, m } = parseIso(today)
  return toIso({ y, m, d: 1 })
}

export function monthEnd(today: IsoDate): IsoDate {
  const { y, m } = parseIso(today)
  return toIso({ y, m, d: daysInMonth(today) })
}

/** The Monday on or before `today`. */
export function mondayOf(today: IsoDate): IsoDate {
  const date = utc(today)
  const sinceMonday = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - sinceMonday)
  return date.toISOString().slice(0, 10)
}

/** Start of "this week" for budgeting: Monday, or the 1st if the month began later (rule 6). */
export function weekStart(today: IsoDate): IsoDate {
  const monday = mondayOf(today)
  const first = monthStart(today)
  return monday < first ? first : monday
}

/** Days left in the month, counting today. */
export function daysLeftInMonth(today: IsoDate): number {
  return daysInMonth(today) - parseIso(today).d + 1
}

const inMonth = (date: IsoDate, today: IsoDate): boolean => date >= monthStart(today) && date <= monthEnd(today)

// ---------------------------------------------------------------- plan (rules 1-5, 11)

export interface Plan {
  income: number
  fixed: number
  variable: number
  essentials: number
  savings: number
  flexibleAllowance: number
  /** Sum of the limits she has given her flexible categories. */
  flexiblePlanned: number
  /** Flexible limits minus the allowance. Positive means the categories ask for more than is available. */
  flexibleOverAssigned: number
  /** Positive when the plan is short each month (rule 11), otherwise 0. */
  shortfall: number
}

/** Total monthly money in. All income sources count, including support paid by a former partner. */
export function totalIncome(income: readonly IncomeSource[]): number {
  return sumBy(income, (i) => i.amount)
}

export function bucketTotal(categories: readonly Category[], bucket: Bucket): number {
  return sumBy(
    categories.filter((c) => c.bucket === bucket),
    (c) => c.monthlyLimit,
  )
}

export function totalSavings(goals: readonly SavingsGoal[]): number {
  return sumBy(goals, (g) => g.monthlyContribution)
}

export function plan(h: Pick<Household, 'income' | 'categories' | 'goals'>): Plan {
  const income = totalIncome(h.income)
  const fixed = bucketTotal(h.categories, 'fixed')
  const variable = bucketTotal(h.categories, 'variable')
  const essentials = sumMoney([fixed, variable])
  const savings = totalSavings(h.goals)
  const flexibleAllowance = sumMoney([income, -essentials, -savings])
  const flexiblePlanned = bucketTotal(h.categories, 'flexible')
  return {
    income,
    fixed,
    variable,
    essentials,
    savings,
    flexibleAllowance,
    flexiblePlanned,
    flexibleOverAssigned: sumMoney([flexiblePlanned, -flexibleAllowance]),
    shortfall: flexibleAllowance < 0 ? -flexibleAllowance : 0,
  }
}

export interface ShortfallWarning {
  shortfall: number
  income: number
  essentials: number
  savings: number
}

/** Data for the rule-11 warning, or null when the plan balances. Wording lives in `planShortfallMessage`. */
export function shortfallWarning(p: Plan): ShortfallWarning | null {
  if (p.shortfall <= 0) return null
  return { shortfall: p.shortfall, income: p.income, essentials: p.essentials, savings: p.savings }
}

export function planShortfallMessage(w: ShortfallWarning, fmt: (n: number) => string): string {
  return (
    `Your plan is ${fmt(w.shortfall)} short each month. ` +
    `Money in: ${fmt(w.income)}. Bills and essentials: ${fmt(w.essentials)}. Saving: ${fmt(w.savings)}. ` +
    `More is going out than coming in. Lowering savings for now is a fine first step.`
  )
}

/** Weekly flexible budget (rule 6): max(0, allowance) x 12 / 52, to the cent. */
export function weeklyBudget(flexibleAllowance: number): number {
  return fromCents(Math.round((Math.max(0, toCents(flexibleAllowance)) * 12) / 52))
}

// ---------------------------------------------------------------- spending (rules 5-7)

export interface CategorySpending {
  categoryId: string
  bucket: Bucket
  limit: number
  spent: number
  /** limit - spent. Negative when over. */
  left: number
  /** For variable categories: the part past the limit, which comes out of flexible money (rule 7). */
  overspill: number
}

/** A dated amount that counts against flexible money. */
interface FlexibleCharge {
  date: IsoDate
  amount: number
}

/**
 * Flexible-money charges for the month: every flexible transaction, plus the
 * part of each variable transaction that pushed its category past its limit.
 * The overspill is dated to the transaction that caused it, so it lands in the
 * right week. Each dollar is counted exactly once.
 */
function flexibleCharges(categories: readonly Category[], monthTx: readonly Transaction[]): FlexibleCharge[] {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const charges: FlexibleCharge[] = []
  const runningVariable = new Map<string, number>() // cents spent so far, per variable category

  const ordered = [...monthTx].sort((a, b) => a.spentOn.localeCompare(b.spentOn) || a.id.localeCompare(b.id))
  for (const t of ordered) {
    const c = byId.get(t.categoryId)
    if (!c) continue
    if (c.bucket === 'flexible') {
      charges.push({ date: t.spentOn, amount: t.amount })
    } else if (c.bucket === 'variable') {
      const limit = toCents(c.monthlyLimit)
      const before = runningVariable.get(c.id) ?? 0
      const after = before + toCents(t.amount)
      runningVariable.set(c.id, after)
      const spill = Math.max(0, after - Math.max(before, limit))
      if (spill > 0) charges.push({ date: t.spentOn, amount: fromCents(spill) })
    }
  }
  return charges
}

export interface MonthSpending {
  plan: Plan
  categories: CategorySpending[]
  /** Flexible-category spending plus variable overspill, this month. */
  flexibleSpent: number
  /** Headline number: flexibleAllowance - flexibleSpent (rule 5). */
  leftThisMonth: number
  weekly: number
  weekStart: IsoDate
  weekSpent: number
  /** weekly - weekSpent, never more than leftThisMonth (rule 6). */
  leftThisWeek: number
}

export function monthTransactions(transactions: readonly Transaction[], today: IsoDate): Transaction[] {
  return transactions.filter((t) => inMonth(t.spentOn, today))
}

export function monthSpending(h: Household, today: IsoDate): MonthSpending {
  const p = plan(h)
  const tx = monthTransactions(h.transactions, today)

  const categories: CategorySpending[] = h.categories.map((c) => {
    const spent = sumBy(
      tx.filter((t) => t.categoryId === c.id),
      (t) => t.amount,
    )
    const left = sumMoney([c.monthlyLimit, -spent])
    return {
      categoryId: c.id,
      bucket: c.bucket,
      limit: c.monthlyLimit,
      spent,
      left,
      overspill: c.bucket === 'variable' && left < 0 ? -left : 0,
    }
  })

  const charges = flexibleCharges(h.categories, tx)
  const flexibleSpent = sumBy(charges, (x) => x.amount)
  const leftThisMonth = sumMoney([p.flexibleAllowance, -flexibleSpent])

  const start = weekStart(today)
  const weekSpent = sumBy(
    charges.filter((x) => x.date >= start && x.date <= today),
    (x) => x.amount,
  )
  const weekly = weeklyBudget(p.flexibleAllowance)
  const leftThisWeek = Math.min(sumMoney([weekly, -weekSpent]), leftThisMonth)

  return { plan: p, categories, flexibleSpent, leftThisMonth, weekly, weekStart: start, weekSpent, leftThisWeek }
}

export type PaceStatus = 'ok' | 'ahead' | 'over'

/** Where even spending would be today, as a share of the month (0-1). */
export function evenPace(today: IsoDate): number {
  return parseIso(today).d / daysInMonth(today)
}

/** On track / ahead of pace / over, for a category progress bar. "Ahead" allows 8 points of slack. */
export function paceStatus(spent: number, limit: number, today: IsoDate): PaceStatus {
  if (spent > limit) return 'over'
  if (limit > 0 && spent / limit > evenPace(today) + 0.08) return 'ahead'
  return 'ok'
}

// ---------------------------------------------------------------- ownership (rule 8)

export interface Position {
  /** Assets owned `mine`. */
  assets: number
  /** Debts owned `mine`. */
  debts: number
  /** Her net position: assets - debts, `mine` only. */
  net: number
  /** Joint items: tracked separately, never in `net`. */
  jointAssets: number
  jointDebts: number
  /** Former partner's items: reference only. */
  formerPartnerAssets: number
  formerPartnerDebts: number
}

export function position(h: Pick<Household, 'accounts' | 'debts'>): Position {
  const owned = <T extends { owner: Owner }>(xs: readonly T[], o: Owner) => xs.filter((x) => x.owner === o)
  const assets = sumBy(owned(h.accounts, 'mine'), (a) => a.balance)
  const debts = sumBy(owned(h.debts, 'mine'), (d) => d.balance)
  return {
    assets,
    debts,
    net: sumMoney([assets, -debts]),
    jointAssets: sumBy(owned(h.accounts, 'joint'), (a) => a.balance),
    jointDebts: sumBy(owned(h.debts, 'joint'), (d) => d.balance),
    formerPartnerAssets: sumBy(owned(h.accounts, 'former_partner'), (a) => a.balance),
    formerPartnerDebts: sumBy(owned(h.debts, 'former_partner'), (d) => d.balance),
  }
}

/** Minimums on debts that are hers become the fixed bill "Minimum debt payments" (onboarding step 8). */
export function minimumDebtPayments(debts: readonly Debt[]): number {
  return sumBy(
    debts.filter((d) => d.owner === 'mine'),
    (d) => d.minimumPayment,
  )
}

/** Full amount of a joint bill, for display only (rule 10). Her share stays the limit. */
export function fullBillAmount(herShare: number, splitPct: number | null | undefined): number {
  if (!splitPct || splitPct <= 0) return herShare
  return roundMoney((herShare * 100) / splitPct)
}

// ---------------------------------------------------------------- goals (rule 9)

/** Months until `remaining` is covered at `monthly` a month. 0 if already there, null if no monthly amount. */
export function monthsToReach(remaining: number, monthly: number): number | null {
  if (remaining <= 0) return 0
  if (monthly <= 0) return null
  return Math.ceil(toCents(remaining) / toCents(monthly))
}

export interface EmergencyFund {
  /** Her own target if she set one, otherwise the automatic one (3 x essentials). */
  target: number
  /** 3 x essentials. */
  automaticTarget: number
  /** True when she chose her own target. */
  customTarget: boolean
  /** Balances of `savings` accounts owned `mine`. */
  current: number
  remaining: number
  monthly: number
  /** 0 when reached, null when no monthly amount is set. */
  monthsToTarget: number | null
  /** 0-1, capped at 1. */
  progress: number
  reached: boolean
}

export function emergencyFund(h: Pick<Household, 'income' | 'categories' | 'goals' | 'accounts'>): EmergencyFund {
  const { essentials } = plan(h)
  const automaticTarget = fromCents(toCents(essentials) * 3)
  const goal = h.goals.find((g) => g.isEmergencyFund)
  // Rule 9, with her say: a target she typed in wins; otherwise 3 months of essentials.
  const custom = goal?.targetAmount != null && goal.targetAmount > 0 ? roundMoney(goal.targetAmount) : null
  const target = custom ?? automaticTarget
  const current = sumBy(
    h.accounts.filter((a) => a.owner === 'mine' && a.type === 'savings'),
    (a) => a.balance,
  )
  const remaining = Math.max(0, sumMoney([target, -current]))
  const monthly = goal?.monthlyContribution ?? 0
  return {
    target,
    automaticTarget,
    customTarget: custom !== null,
    current,
    remaining,
    monthly,
    monthsToTarget: monthsToReach(remaining, monthly),
    progress: target > 0 ? Math.min(1, current / target) : 1,
    reached: current >= target,
  }
}

export interface GoalProgress {
  id: string
  target: number
  current: number
  remaining: number
  monthsToTarget: number | null
  progress: number
  reached: boolean
}

/** Progress for a custom (non-emergency) goal. */
export function goalProgress(g: SavingsGoal): GoalProgress {
  const target = g.targetAmount ?? 0
  const remaining = Math.max(0, sumMoney([target, -g.currentAmount]))
  return {
    id: g.id,
    target,
    current: g.currentAmount,
    remaining,
    monthsToTarget: monthsToReach(remaining, g.monthlyContribution),
    progress: target > 0 ? Math.min(1, g.currentAmount / target) : 1,
    reached: g.currentAmount >= target,
  }
}

// ---------------------------------------------------------------- afford check

export type AffordVerdict =
  | 'enter_amount'
  /** Fits this week, the month and the category. */
  | 'fits'
  /** Fits the month, but more than this week's share. */
  | 'over_week'
  /** Fits, but takes the category past its plan. */
  | 'over_category'
  /** Flexible money doesn't cover it; the rest would come from savings. */
  | 'dips_into_savings'

export interface BeforeAfter {
  before: number
  after: number
}

export interface AffordResult {
  verdict: AffordVerdict
  amount: number
  categoryId: string
  /** How much of the amount comes out of flexible money. */
  flexibleHit: number
  /** How much flexible money can't cover, and would come from savings. */
  fromSavings: number
  week: BeforeAfter
  month: BeforeAfter
  category: BeforeAfter
  /**
   * How many weeks later the emergency fund would be reached.
   * 0 = no change. null = it would use savings, but there's no monthly amount to measure a delay against.
   */
  emergencyDelayWeeks: number | null
  daysLeftInMonth: number
}

const WEEKS_PER_MONTH = 52 / 12

/**
 * "Can I afford it?" for a flexible or variable category.
 * Variable spending only touches flexible money once the category is past its limit (rule 7).
 */
export function affordCheck(h: Household, today: IsoDate, amount: number, categoryId: string): AffordResult {
  const category = h.categories.find((c) => c.id === categoryId)
  if (!category) throw new RangeError(`Unknown category "${categoryId}"`)
  if (category.bucket === 'fixed') throw new RangeError('The afford check is for flexible and variable categories')

  const s = monthSpending(h, today)
  const cs = s.categories.find((c) => c.categoryId === categoryId)
  const categoryLeft = cs ? cs.left : category.monthlyLimit
  const amt = Math.max(0, roundMoney(amount))

  const flexibleHit =
    category.bucket === 'flexible' ? amt : Math.max(0, sumMoney([amt, -Math.max(categoryLeft, 0)]))
  const fromSavings = Math.max(0, sumMoney([flexibleHit, -Math.max(s.leftThisMonth, 0)]))

  const week = { before: s.leftThisWeek, after: sumMoney([s.leftThisWeek, -flexibleHit]) }
  const month = { before: s.leftThisMonth, after: sumMoney([s.leftThisMonth, -flexibleHit]) }
  const cat = { before: categoryLeft, after: sumMoney([categoryLeft, -amt]) }

  const efMonthly = h.goals.find((g) => g.isEmergencyFund)?.monthlyContribution ?? 0
  const emergencyDelayWeeks =
    fromSavings <= 0 ? 0 : efMonthly > 0 ? Math.max(1, Math.round((fromSavings / efMonthly) * WEEKS_PER_MONTH)) : null

  let verdict: AffordVerdict
  if (amt <= 0) verdict = 'enter_amount'
  else if (fromSavings > 0) verdict = 'dips_into_savings'
  else if (week.after < 0) verdict = 'over_week'
  else if (cat.after < 0) verdict = 'over_category'
  else verdict = 'fits'

  return {
    verdict,
    amount: amt,
    categoryId,
    flexibleHit,
    fromSavings,
    week,
    month,
    category: cat,
    emergencyDelayWeeks,
    daysLeftInMonth: daysLeftInMonth(today),
  }
}

// ---------------------------------------------------------------- onboarding defaults

export interface FlexibleSplit {
  name: string
  monthlyLimit: number
}

/**
 * Starting flexible categories from the allowance (SPEC onboarding):
 * Dining out 25%, Kids' activities 20% (if children), Clothing 15%, Personal care 15%,
 * Gifts & other the remainder. Whole dollars; the remainder absorbs rounding so the
 * categories add up to the allowance exactly.
 */
export function defaultFlexibleCategories(flexibleAllowance: number, hasChildren: boolean): FlexibleSplit[] {
  const total = Math.max(0, Math.floor(flexibleAllowance))
  const shares: [string, number][] = [
    ['Dining out', 0.25],
    ...(hasChildren ? ([["Kids' activities", 0.2]] as [string, number][]) : []),
    ['Clothing', 0.15],
    ['Personal care', 0.15],
  ]
  const out = shares.map(([name, pct]) => ({ name, monthlyLimit: Math.floor(total * pct) }))
  const used = out.reduce((t, c) => t + c.monthlyLimit, 0)
  out.push({ name: 'Gifts & other', monthlyLimit: total - used })
  return out
}

// ---------------------------------------------------------------- calendar: bills and support

/** The next date on or after `today` that falls on `day` of a month (days are 1-28, so every month has one). */
export function nextOnDay(day: number, today: IsoDate): IsoDate {
  const t = parseIso(today)
  if (day >= t.d) return toIso({ y: t.y, m: t.m, d: day })
  return t.m === 12 ? toIso({ y: t.y + 1, m: 1, d: day }) : toIso({ y: t.y, m: t.m + 1, d: day })
}

/** Whole days from `from` to `to`. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000)
}

export interface UpcomingItem {
  kind: 'bill' | 'incoming'
  id: string
  name: string
  amount: number
  date: IsoDate
  daysAway: number
  owner: Owner
}

/** Fixed bills and incoming support payments due within `withinDays` of today, soonest first. */
export function upcoming(h: Pick<Household, 'categories' | 'income'>, today: IsoDate, withinDays = 30): UpcomingItem[] {
  const items: UpcomingItem[] = []
  for (const c of h.categories) {
    if (c.bucket !== 'fixed' || !c.dueDay || c.monthlyLimit <= 0) continue
    const date = nextOnDay(c.dueDay, today)
    items.push({ kind: 'bill', id: c.id, name: c.name, amount: c.monthlyLimit, date, daysAway: daysBetween(today, date), owner: c.owner })
  }
  for (const i of h.income) {
    if (!i.isSupport || i.amount <= 0) continue
    const date = nextOnDay(i.payDay ?? 1, today)
    items.push({ kind: 'incoming', id: i.id, name: i.name, amount: i.amount, date, daysAway: daysBetween(today, date), owner: i.owner })
  }
  return items.filter((x) => x.daysAway <= withinDays).sort((a, b) => a.daysAway - b.daysAway || a.name.localeCompare(b.name))
}

export type SupportState = 'received' | 'expected' | 'late'

/** Whether this month's support payment has arrived, is still to come, or is past its usual day. */
export function supportState(payDay: number, today: IsoDate, receivedThisMonth: boolean): SupportState {
  if (receivedThisMonth) return 'received'
  return parseIso(today).d >= payDay ? 'late' : 'expected'
}

// ---------------------------------------------------------------- shared child costs

export interface ChildCost {
  amount: number
  /** Her share, 0-100. */
  herSharePct: number
  paidBy: 'me' | 'former_partner'
  settled: boolean
}

/**
 * Who owes whom for one shared child cost.
 * Positive: her former partner owes her. Negative: she owes her former partner. 0 once settled.
 */
export function childCostBalance(c: ChildCost): number {
  if (c.settled) return 0
  const pct = Math.min(100, Math.max(0, c.herSharePct))
  const cents = toCents(c.amount)
  return c.paidBy === 'me' ? fromCents(Math.round((cents * (100 - pct)) / 100)) : -fromCents(Math.round((cents * pct) / 100))
}

/** Net of all unsettled shared child costs, in the same sign as `childCostBalance`. */
export function childCostsNet(costs: readonly ChildCost[]): number {
  return sumBy(costs, childCostBalance)
}
