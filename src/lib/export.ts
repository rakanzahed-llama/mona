/**
 * Exports for Profile: transactions as CSV, everything as JSON, and a short summary
 * she can paste for a lawyer or counsellor. Figures come from finance.ts.
 */
import { emergencyFund, monthSpending, position, type IsoDate } from './finance'
import { formatMoney as fmt } from './format'
import { shortDate } from './dates'
import { toHousehold, type HouseholdData, type Row } from './household-data'

/**
 * One CSV cell. Quotes when needed, and stops spreadsheet apps from running a cell
 * as a formula (a description starting with "=", "+", "-" or "@" is prefixed with ').
 */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return ''
  let s = typeof v === 'number' ? String(v) : String(v)
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
}

const SOURCE: Record<string, string> = { manual: 'Added by you', csv: 'Bank statement', bank: 'Bank', mona: 'Ask Mona' }

export function transactionsCsv(transactions: readonly Row<'transactions'>[], categories: readonly Row<'budget_categories'>[]): string {
  const cat = new Map(categories.map((c) => [c.id, c]))
  const rows = [...transactions]
    .sort((a, b) => a.spent_on.localeCompare(b.spent_on) || a.created_at.localeCompare(b.created_at))
    .map((t) => [t.spent_on, cat.get(t.category_id)?.name ?? 'Removed category', cat.get(t.category_id)?.bucket ?? '', t.amount, t.note ?? '', SOURCE[t.source] ?? t.source])
  return toCsv([['date', 'category', 'bucket', 'amount', 'note', 'source'], ...rows])
}

/** A plain-text summary of where things stand, for pasting into an email or notes. */
export function summaryText(d: HouseholdData, today: IsoDate): string {
  const h = toHousehold(d)
  const s = monthSpending(h, today)
  const pos = position(h)
  const ef = emergencyFund(h)
  const name = d.profile.first_name || 'My'
  return [
    `${name === 'My' ? 'My' : `${name}’s`} money summary, ${shortDate(today)}`,
    `Income: ${fmt(s.plan.income)}/month`,
    `Essentials: ${fmt(s.plan.essentials)} · Savings: ${fmt(s.plan.savings)} · Flexible: ${fmt(s.plan.flexibleAllowance)}`,
    `Left to spend this month: ${fmt(s.leftThisMonth)}`,
    `Net position (mine only): ${fmt(pos.net)}`,
    `Joint, tracked separately: ${fmt(pos.jointAssets)} assets, ${fmt(pos.jointDebts)} debts`,
    `Emergency fund: ${fmt(ef.current)} of ${fmt(ef.target)}`,
  ].join('\n')
}

/** Saves text as a file on her device. */
export function downloadFile(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
