import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useSheets, type FormValues } from '~/components/Sheets'
import { usePdfExport } from '~/components/usePdfExport'
import { Alert, Amt, Card, List, Muted, Pill, Row, btn, smallLink } from '~/components/ui'
import { monthStart, roundMoney, supportSummary, type IsoDate, type SupportEntry, type SupportEntryStatus, type SupportMatch, type SupportStatus } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { HELP } from '~/lib/field-help'
import { ordinal, shortDate } from '~/lib/dates'
import { useChange, type HouseholdData } from '~/lib/household'
import { toSupportRecords, toSupportSources } from '~/lib/household-data'
import { SUPPORT_STATUS_LABEL } from '~/lib/reports'
import { recordMatchOps, recordSupportOps, supportMatches } from '~/lib/support-actions'
import { DocLink, useLinkedDocs } from './DocLink'

const TONE: Record<SupportEntryStatus, 'ok' | 'warn' | 'over' | 'joint'> = { received: 'ok', late: 'warn', partial: 'warn', missed: 'over', unmarked: 'joint', due: 'joint' }
const monthLong = (iso: IsoDate) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
const STATUSES: [SupportStatus, string][] = [
  ['received', 'Received in full, on time'],
  ['late', 'Received in full, but late'],
  ['partial', 'Only part of it arrived'],
  ['missed', 'Nothing arrived'],
]

const DISMISSED_KEY = 'mona_dismissed_deposits'
function readDismissed(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** The month-by-month record for each support payment, with arrears and bank deposits that look like a payment. */
export function SupportRecord({ data, today }: { data: HouseholdData; today: IsoDate }) {
  const sources = toSupportSources(data)
  const { change } = useChange()
  const { openForm } = useSheets()
  const pdf = usePdfExport()
  const [dismissed, setDismissed] = useState<string[]>(readDismissed)
  const [showAll, setShowAll] = useState(false)
  const linked = useLinkedDocs()
  if (!sources.length) return null
  const records = toSupportRecords(data)
  const matches = supportMatches(data, today).filter((m) => !dismissed.includes(m.depositId))

  function dismiss(m: SupportMatch) {
    const next = [...dismissed, m.depositId].slice(-200)
    setDismissed(next)
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next))
    } catch {
      /* storage blocked: it just comes back next time */
    }
  }

  function record(sourceId: string, e: SupportEntry) {
    const source = data.income.find((i) => i.id === sourceId)!
    const existing = data.receipts.find((r) => r.income_source_id === sourceId && r.month === e.month)
    openForm({
      title: `${source.name}, ${monthLong(e.month)}`,
      sub: `${fmt(e.expected)} was due on ${shortDate(e.dueDate)}.`,
      fields: [
        { key: 'status', label: 'What happened', type: 'select', value: existing?.status ?? 'received', options: STATUSES, info: HELP.supportWhat },
        { key: 'amount', label: 'Amount that arrived', type: 'number', value: existing?.amount ?? e.expected, hint: 'Leave as is for Nothing arrived.', info: HELP.supportAmount },
        { key: 'on', label: 'Date it arrived', type: 'date', value: existing?.received_on ?? (today < e.dueDate ? today : e.dueDate) },
        { key: 'note', label: 'Note (optional)', value: existing?.note, placeholder: 'e.g. Paid by bank transfer', maxLength: 200 },
      ],
      onSave: (v: FormValues) => {
        const status = STATUSES.find(([s]) => s === v.status)?.[0] ?? 'received'
        const on = /^\d{4}-\d{2}-\d{2}$/.test(String(v.on)) ? String(v.on) : null
        if (status !== 'missed' && !on) return 'Add the date it arrived.'
        if (on && on > today) return 'The date can’t be in the future.'
        const amount = roundMoney(Number(v.amount) || 0)
        if (status === 'partial' && amount >= e.expected) return `Partial means less than ${fmt(e.expected)}. Choose Received if it all arrived.`
        const ops = recordSupportOps(data, { incomeSourceId: sourceId, month: e.month, status, amount, receivedOn: on, note: String(v.note || '') || null, bankItemId: existing?.bank_item_id ?? null })
        if (typeof ops === 'string') return ops
        change(ops, { message: `${monthLong(e.month)}: ${SUPPORT_STATUS_LABEL[status].toLowerCase()}` })
      },
      onDelete: existing ? () => void change([{ kind: 'delete', list: 'receipts', id: existing.id }], { message: 'Record removed' }) : undefined,
      deleteLabel: 'Clear this month',
    })
  }

  function editSince(sourceId: string, since: IsoDate) {
    openForm({
      title: 'When did payments start?',
      sub: 'Mona lists one expected payment a month from here.',
      fields: [{ key: 'since', label: 'First month a payment was due', type: 'date', value: since, info: HELP.supportSince }],
      onSave: (v) => {
        const d = String(v.since)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 'Choose a date.'
        if (d > today) return 'Choose this month or earlier.'
        change([{ kind: 'update', list: 'income', id: sourceId, patch: { support_since: monthStart(d) } }], { message: 'Saved' })
      },
    })
  }

  return (
    <>
      {sources.map((s) => {
        const sum = supportSummary(s, records, today)
        const newestFirst = [...sum.entries].reverse()
        const shown = showAll ? newestFirst : newestFirst.slice(0, 6)
        const mine = matches.filter((m) => m.incomeSourceId === s.id)
        return (
          <Card key={s.id} data-testid="support-record">
            <Row>
              <h2>{s.name}</h2>
              <Pill tone="ex">From former partner</Pill>
            </Row>
            <Muted className="mt-1">
              {fmt(s.amount)} a month, due on the {ordinal(s.payDay)}. Since {monthLong(sum.entries[0]!.month)}.{' '}
              <button type="button" className={smallLink} onClick={() => editSince(s.id, sum.entries[0]!.month)}>
                Change
              </button>
            </Muted>

            <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <div className="text-sm text-soft">Unpaid to date</div>
                <div className={`text-[26px] font-semibold tabular-nums ${sum.arrears > 0 ? 'text-rose' : ''}`} data-testid="arrears">
                  {fmt(sum.arrears)}
                </div>
              </div>
              <div>
                <div className="text-sm text-soft">Received</div>
                <div className="text-[26px] font-semibold tabular-nums">{fmt(sum.received)}</div>
              </div>
            </div>
            <Muted className="mt-1">
              From the months you’ve recorded.
              {sum.unmarked > 0 && ` ${sum.unmarked} past month${sum.unmarked === 1 ? ' isn’t' : 's aren’t'} recorded yet, so ${sum.unmarked === 1 ? 'it isn’t' : 'they aren’t'} counted.`}
            </Muted>

            {mine.map((m) => (
              <div key={m.depositId} className="mt-3">
                <Alert
                  tone="info"
                  actions={
                    <button type="button" className={btn('solid', 'sm')} onClick={() => recordMatch(m)}>
                      Record it
                    </button>
                  }
                  more={
                    <button type="button" className={btn('plain', 'sm')} onClick={() => dismiss(m)}>
                      Not this one
                    </button>
                  }
                >
                  <p>
                    <b>A deposit of {fmt(m.amount)} on {shortDate(m.postedOn)}</b> looks like the {monthLong(m.month)} payment
                    {m.status === 'partial' ? `, ${fmt(roundMoney(m.expected - m.amount))} short` : m.status === 'late' ? ', a little late' : ''}.
                  </p>
                </Alert>
              </div>
            ))}

            <List>
              {shown.map((e) => (
                <li key={e.month}>
                  <div>
                    <div>
                      {monthLong(e.month)}
                      <DocLink docs={linked('support_receipt_id', data.receipts.find((r) => r.income_source_id === s.id && r.month === e.month)?.id)} />
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-soft">
                      <Pill tone={TONE[e.status]}>{SUPPORT_STATUS_LABEL[e.status]}</Pill>
                      {e.receivedOn ? `arrived ${shortDate(e.receivedOn)}` : `due ${shortDate(e.dueDate)}`}
                    </div>
                  </div>
                  <Amt>
                    {e.status === 'due' || e.status === 'unmarked' ? fmt(e.expected) : `${fmt(e.received)} of ${fmt(e.expected)}`}
                    <br />
                    <button type="button" className={smallLink} onClick={() => record(s.id, e)} aria-label={`Record ${monthLong(e.month)}`}>
                      {e.status === 'due' || e.status === 'unmarked' ? 'Record' : 'Edit'}
                    </button>
                  </Amt>
                </li>
              ))}
            </List>
            {sum.entries.length > 6 && (
              <button type="button" className={btn('plain', 'sm', 'mt-1')} onClick={() => setShowAll((x) => !x)}>
                {showAll ? 'Show recent months' : `Show all ${sum.entries.length} months`}
              </button>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btn('ghost', 'sm')} onClick={() => void pdf.run('support', data, today)} disabled={pdf.busy !== null}>
                {pdf.busy === 'support' ? 'Making PDF…' : 'Support history (PDF)'}
              </button>
              {sum.arrears > 0 && (
                <Link to="/mona" state={{ ask: 'My support payments are behind. What are my options?' }} className={btn('plain', 'sm')}>
                  What can I do?
                </Link>
              )}
            </div>
          </Card>
        )
      })}
    </>
  )

  function recordMatch(m: SupportMatch) {
    const ops = recordMatchOps(data, m)
    if (typeof ops === 'string') return
    change(ops, { message: `Recorded for ${monthLong(m.month)}` })
  }
}

