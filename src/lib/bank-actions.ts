/**
 * Bank inbox actions as data: each turns her tap into a list of changes (Ops)
 * that the household mutation applies optimistically, saves, and can undo.
 * Pure, so the rules in CLAUDE.md "Bank and imports" can be unit tested.
 */
import { guessCategory, ruleFor, suggest, titleCase, vendorKey, REASON, type ImportedRow, type Rule } from './bank'
import type { HouseholdData, Op, Row } from './household'

type Item = Row<'bank_items'>
type BankRule = Row<'bank_rules'>
type Tx = Row<'transactions'>

/** Every bank_items write sends the same columns, so bulk upserts stay uniform. */
function itemRow(i: Item) {
  return {
    id: i.id,
    connection_id: i.connection_id,
    external_id: i.external_id,
    description: i.description,
    amount: i.amount,
    posted_on: i.posted_on,
    account_name: i.account_name,
    status: i.status,
    suggested_category_id: i.suggested_category_id,
    suggest_skip: i.suggest_skip,
    reason: i.reason,
    skipped_by_rule: i.skipped_by_rule,
    auto_included: i.auto_included,
    transaction_id: i.transaction_id,
  }
}
type ItemRow = ReturnType<typeof itemRow>

const ruleRow = (r: Pick<BankRule, 'id' | 'match_text' | 'display_name' | 'action' | 'category_id' | 'learned'>) => ({
  id: r.id,
  match_text: r.match_text,
  display_name: r.display_name,
  action: r.action,
  category_id: r.category_id,
  learned: r.learned,
})

const txRow = (t: Pick<Tx, 'id' | 'category_id' | 'amount' | 'spent_on' | 'note' | 'source'>) => ({
  id: t.id,
  category_id: t.category_id,
  amount: t.amount,
  spent_on: t.spent_on,
  note: t.note,
  source: t.source,
})

export const toRules = (rules: readonly BankRule[]): (Rule & { row: BankRule })[] =>
  rules.map((r) => ({ id: r.id, matchText: r.match_text, action: r.action === 'skip' ? 'skip' : 'categorize', categoryId: r.category_id, row: r }))

function context(d: HouseholdData) {
  return {
    categories: d.categories.map((c) => ({ id: c.id, name: c.name, bucket: c.bucket })),
    rules: toRules(d.bankRules),
    // Spending she logged herself. Bank items she already included are caught by their bank id.
    logged: d.transactions.filter((t) => t.source !== 'csv' && t.source !== 'bank').map((t) => ({ amount: t.amount, spentOn: t.spent_on })),
  }
}

const spendable = (d: HouseholdData, id: string | null) => !!id && d.categories.some((c) => c.id === id && c.bucket !== 'fixed')

/** The learned "this vendor goes in this category" rule for an item, new or updated. Null if nothing changes. */
function learnRule(d: HouseholdData, pending: Map<string, ReturnType<typeof ruleRow>>, description: string, categoryId: string) {
  const key = vendorKey(description)
  if (!key) return
  const existing = pending.get(key) ?? d.bankRules.find((r) => r.action === 'categorize' && r.match_text === key)
  if (existing) {
    if (existing.category_id !== categoryId) pending.set(key, ruleRow({ ...existing, category_id: categoryId }))
    return
  }
  // A broader rule she wrote herself already sends this vendor here: nothing to learn.
  const broader = ruleFor(toRules(d.bankRules), description, 'categorize')
  if (broader?.categoryId === categoryId) return
  pending.set(key, ruleRow({ id: crypto.randomUUID(), match_text: key, display_name: titleCase(key), action: 'categorize', category_id: categoryId, learned: true }))
}

function newTx(item: Pick<Item, 'description' | 'amount' | 'posted_on'>, categoryId: string) {
  return txRow({ id: crypto.randomUUID(), category_id: categoryId, amount: item.amount, spent_on: item.posted_on, note: item.description.slice(0, 80), source: 'csv' })
}

function includeMany(d: HouseholdData, items: { item: Item; categoryId: string; auto?: boolean }[]): Op[] {
  const txs: ReturnType<typeof txRow>[] = []
  const rows: ItemRow[] = []
  const rules = new Map<string, ReturnType<typeof ruleRow>>()
  for (const { item, categoryId, auto } of items) {
    const tx = newTx(item, categoryId)
    txs.push(tx)
    rows.push({ ...itemRow(item), status: 'included', suggested_category_id: categoryId, transaction_id: tx.id, auto_included: !!auto, skipped_by_rule: false })
    learnRule(d, rules, item.description, categoryId)
  }
  const ops: Op[] = []
  if (txs.length) ops.push({ kind: 'put', list: 'transactions', rows: txs })
  if (rows.length) ops.push({ kind: 'put', list: 'bankItems', rows })
  if (rules.size) ops.push({ kind: 'put', list: 'bankRules', rows: [...rules.values()] })
  return ops
}

// ---------------------------------------------------------------- import

export interface ImportPlan {
  ops: Op[]
  added: number
  autoIncluded: number
  skippedByRule: number
  alreadyImported: number
}

/**
 * New statement rows -> review inbox, with suggestions. Rule-skipped vendors go straight to Skipped.
 * connectionId links rows from a live bank connection to it.
 */
export function importOps(d: HouseholdData, rows: readonly ImportedRow[], connectionId: string | null = null): ImportPlan {
  const known = new Set(d.bankItems.map((i) => i.external_id))
  const ctx = context(d)
  const autoOn = d.profile.auto_include_known_vendors
  const fresh = rows.filter((r) => !known.has(r.externalId))
  const items: ItemRow[] = []
  const auto: { item: Item; categoryId: string; auto: boolean }[] = []
  let skippedByRule = 0

  for (const r of fresh) {
    const s = suggest(r, ctx)
    const row: ItemRow = {
      id: crypto.randomUUID(),
      connection_id: connectionId,
      external_id: r.externalId,
      description: r.description,
      amount: r.amount,
      posted_on: r.postedOn,
      account_name: r.accountName,
      status: s.skippedByRule ? 'skipped' : 'review',
      suggested_category_id: s.categoryId,
      suggest_skip: s.skip,
      reason: s.reason,
      skipped_by_rule: s.skippedByRule,
      auto_included: false,
      transaction_id: null,
    }
    if (s.skippedByRule) skippedByRule++
    if (autoOn && s.known && s.categoryId) auto.push({ item: row as Item, categoryId: s.categoryId, auto: true })
    else items.push(row)
  }

  // Auto-included items are written with their transaction, everything else waits for review.
  const included = includeMany(d, auto)
  const autoRows = (included.find((o) => o.kind === 'put' && o.list === 'bankItems') as { rows: ItemRow[] } | undefined)?.rows ?? []
  const ops: Op[] = included.filter((o) => o.kind === 'put' && o.list === 'transactions')
  const allItems = [...items, ...autoRows]
  if (allItems.length) ops.push({ kind: 'put', list: 'bankItems', rows: allItems })
  ops.push(...included.filter((o) => o.kind === 'put' && o.list === 'bankRules'))
  return { ops, added: fresh.length, autoIncluded: auto.length, skippedByRule, alreadyImported: rows.length - fresh.length }
}

// ---------------------------------------------------------------- one item

/** Include: creates the transaction and remembers the vendor's category. */
export function includeOps(d: HouseholdData, item: Item, categoryId: string | null): Op[] | null {
  if (!spendable(d, categoryId)) return null
  return includeMany(d, [{ item, categoryId: categoryId! }])
}

export function skipOps(item: Item): Op[] {
  return [{ kind: 'put', list: 'bankItems', rows: [{ ...itemRow(item), status: 'skipped' }] }]
}

/** Back to review from Included or Skipped. Removes the transaction it created, if any. */
export function reopenOps(item: Item): Op[] {
  const ops: Op[] = [{ kind: 'put', list: 'bankItems', rows: [{ ...itemRow(item), status: 'review', transaction_id: null, auto_included: false, skipped_by_rule: false }] }]
  if (item.transaction_id) ops.push({ kind: 'remove', list: 'transactions', ids: [item.transaction_id] })
  return ops
}

/** "Include this one" on a vendor she always skips: back to review, the rule stays. */
export function includeThisOneOps(d: HouseholdData, item: Item): Op[] {
  const categoryId = guessCategory(item.description, context(d))
  return [
    {
      kind: 'put',
      list: 'bankItems',
      rows: [{ ...itemRow(item), status: 'review', skipped_by_rule: false, suggest_skip: false, reason: null, suggested_category_id: categoryId }],
    },
  ]
}

export function setCategoryOps(item: Item, categoryId: string): Op[] {
  return [{ kind: 'put', list: 'bankItems', rows: [{ ...itemRow(item), suggested_category_id: categoryId }] }]
}

// ---------------------------------------------------------------- rules

/** Upserts a rule and applies it to everything waiting for review. */
function applyRule(d: HouseholdData, rule: ReturnType<typeof ruleRow>): Op[] {
  const ops: Op[] = [{ kind: 'put', list: 'bankRules', rows: [rule] }]
  const hits = d.bankItems.filter((i) => i.status === 'review' && i.amount > 0 && i.description.toLowerCase().includes(rule.match_text))
  if (hits.length)
    ops.push({
      kind: 'put',
      list: 'bankItems',
      rows: hits.map((i) =>
        rule.action === 'skip'
          ? { ...itemRow(i), status: 'skipped', skipped_by_rule: true, suggest_skip: true, reason: REASON.vendorSkipped }
          : { ...itemRow(i), suggested_category_id: rule.category_id, suggest_skip: false, reason: null },
      ),
    })
  return ops
}

/** "Always skip this vendor". */
export function alwaysSkipOps(d: HouseholdData, item: Item): { ops: Op[]; name: string } | null {
  const key = vendorKey(item.description)
  if (!key) return null
  const existing = d.bankRules.find((r) => r.action === 'skip' && r.match_text === key)
  const rule = ruleRow(existing ?? { id: crypto.randomUUID(), match_text: key, display_name: titleCase(key), action: 'skip', category_id: null, learned: true })
  return { ops: applyRule(d, rule), name: rule.display_name }
}

/** A rule she writes: "If the description contains X, then skip / put in category Y". */
export function addRuleOps(d: HouseholdData, text: string, action: 'skip' | 'categorize', categoryId: string | null): Op[] | string {
  const match = text.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 60)
  if (match.length < 2) return 'Enter a word or vendor name.'
  if (action === 'categorize' && !spendable(d, categoryId)) return 'Choose a category.'
  const existing = d.bankRules.find((r) => r.action === action && r.match_text === match)
  const rule = ruleRow({
    id: existing?.id ?? crypto.randomUUID(),
    match_text: match,
    display_name: titleCase(match),
    action,
    category_id: action === 'skip' ? null : categoryId,
    learned: false,
  })
  return applyRule(d, rule)
}

// ---------------------------------------------------------------- everything

/** "Accept all suggestions": skip what's suggested to skip, include the rest that has a category. */
export function acceptAllOps(d: HouseholdData): { ops: Op[]; included: number; skipped: number } {
  const review = d.bankItems.filter((i) => i.status === 'review')
  const toSkip = review.filter((i) => i.suggest_skip || i.amount < 0)
  const toInclude = review.filter((i) => !i.suggest_skip && i.amount > 0 && spendable(d, i.suggested_category_id))
  const ops = includeMany(
    d,
    toInclude.map((item) => ({ item, categoryId: item.suggested_category_id! })),
  )
  if (toSkip.length) ops.push({ kind: 'put', list: 'bankItems', rows: toSkip.map((i) => ({ ...itemRow(i), status: 'skipped' })) })
  return { ops, included: toInclude.length, skipped: toSkip.length }
}
