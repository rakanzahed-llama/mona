/**
 * Support payment record and arrangement actions as data (Ops), like bank-actions.ts:
 * the household mutation applies them optimistically, saves them and can undo them.
 * Money figures come from finance.ts.
 */
import { matchSupportDeposits, monthStart, roundMoney, type Deposit, type IsoDate, type SupportMatch, type SupportStatus } from './finance'
import { toSupportRecords, toSupportSources, type HouseholdData } from './household-data'
import type { Op } from './household'

/** Money coming in from her bank items that hasn't already been used for a support payment or included as spending. */
export function supportDeposits(d: Pick<HouseholdData, 'bankItems' | 'receipts'>): Deposit[] {
  const used = new Set(d.receipts.map((r) => r.bank_item_id).filter(Boolean))
  return d.bankItems.filter((i) => i.amount < 0 && i.status !== 'included' && !used.has(i.id)).map((i) => ({ id: i.id, amount: roundMoney(-i.amount), postedOn: i.posted_on }))
}

/** Deposits that look like a support payment, for months she hasn't recorded. */
export function supportMatches(d: HouseholdData, today: IsoDate): SupportMatch[] {
  return matchSupportDeposits(toSupportSources(d), toSupportRecords(d), supportDeposits(d), today)
}

export interface RecordSupport {
  incomeSourceId: string
  /** Any day in the month the payment is for. */
  month: IsoDate
  status: SupportStatus
  /** What arrived. Ignored (0) when missed. */
  amount: number
  receivedOn: IsoDate | null
  note?: string | null
  bankItemId?: string | null
}

/** Records (or replaces) one month's support payment. Linking a bank deposit also moves it out of the review inbox. */
export function recordSupportOps(d: HouseholdData, r: RecordSupport): Op[] | string {
  const source = d.income.find((i) => i.id === r.incomeSourceId && i.is_support)
  if (!source) return 'That support payment wasn’t found.'
  const month = monthStart(r.month)
  const amount = r.status === 'missed' ? 0 : roundMoney(r.amount)
  if (!(amount >= 0) || amount > 1_000_000) return 'Enter the amount that arrived.'
  if (r.status === 'partial' && amount <= 0) return 'Enter the part that arrived, or choose Missed.'
  const existing = d.receipts.find((x) => x.income_source_id === source.id && x.month === month)
  const ops: Op[] = [
    {
      kind: 'put',
      list: 'receipts',
      rows: [
        {
          id: existing?.id ?? crypto.randomUUID(),
          income_source_id: source.id,
          month,
          status: r.status,
          amount,
          received_on: r.status === 'missed' ? null : r.receivedOn,
          expected_amount: existing?.expected_amount ?? source.amount,
          note: r.note?.slice(0, 200) || null,
          bank_item_id: r.bankItemId ?? null,
        },
      ],
    },
  ]
  const item = r.bankItemId ? d.bankItems.find((i) => i.id === r.bankItemId) : undefined
  if (item && item.status === 'review') ops.push({ kind: 'update', list: 'bankItems', id: item.id, patch: { status: 'skipped', reason: `Recorded as ${source.name}` } })
  return ops
}

/** Records a matched deposit as that month's support payment. */
export function recordMatchOps(d: HouseholdData, m: SupportMatch): Op[] | string {
  return recordSupportOps(d, { incomeSourceId: m.incomeSourceId, month: m.month, status: m.status, amount: m.amount, receivedOn: m.postedOn, bankItemId: m.depositId })
}

/** "Paid this month" for a bill her former partner agreed to pay. */
export function markArrangementPaidOps(d: HouseholdData, arrangementId: string, today: IsoDate): Op[] {
  const month = monthStart(today)
  if (d.arrangementPayments.some((p) => p.arrangement_id === arrangementId && p.month === month)) return []
  return [{ kind: 'insert', list: 'arrangementPayments', row: { id: crypto.randomUUID(), arrangement_id: arrangementId, month, paid_on: today } }]
}
