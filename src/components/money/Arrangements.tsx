import { Link } from '@tanstack/react-router'
import { useSheets, type FormValues } from '~/components/Sheets'
import { Alert, Amt, Card, List, Muted, Pill, Row, btn, smallLink } from '~/components/ui'
import { arrangementChecks, roundMoney, type ArrangementState, type IsoDate } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { HELP } from '~/lib/field-help'
import { shortDate } from '~/lib/dates'
import { toHousehold, useChange, type HouseholdData, type Row as DbRow } from '~/lib/household'
import { toArrangementPayments, toArrangements } from '~/lib/household-data'
import { markArrangementPaidOps } from '~/lib/support-actions'
import { DocLink, useLinkedDocs } from './DocLink'

type Arrangement = DbRow<'arrangements'>
const PAYERS: [string, string][] = [
  ['former_partner', 'My former partner pays'],
  ['me', 'I pay'],
  ['split', 'We split it'],
]
const STATE: Partial<Record<ArrangementState, [string, 'ok' | 'joint' | 'over']>> = {
  paid: ['Paid this month', 'ok'],
  due: ['Not due yet', 'joint'],
  missing: ['No payment shows', 'over'],
  not_started: ['Starts later', 'joint'],
}
const payerText = (a: Arrangement) => (a.payer === 'me' ? 'You pay' : a.payer === 'former_partner' ? 'Former partner pays' : `Split, your share ${a.her_share_pct}%`)

/** Temporary separation agreements: who pays what, and a flag when a bill he agreed to pay shows no payment. */
export function Arrangements({ data, today }: { data: HouseholdData; today: IsoDate }) {
  const { change } = useChange()
  const { openForm } = useSheets()
  const checks = arrangementChecks(toHousehold(data), toArrangements(data), toArrangementPayments(data), today)
  const check = (id: string) => checks.find((c) => c.id === id)
  const missing = data.arrangements.filter((a) => check(a.id)?.state === 'missing')
  const bills = data.categories.filter((c) => c.bucket === 'fixed')
  const linked = useLinkedDocs()

  function edit(x: Arrangement | null) {
    const link = x?.category_id ? `cat:${x.category_id}` : x?.debt_id ? `debt:${x.debt_id}` : 'none'
    openForm({
      title: x ? 'Edit arrangement' : 'Add an arrangement',
      sub: 'A temporary agreement about who pays what, for example until your divorce or separation is final. Linking it to a bill lets Mona tell you if a payment doesn’t show.',
      fields: [
        { key: 'title', label: 'What is it?', value: x?.title, placeholder: 'e.g. He pays the mortgage', maxLength: 80 },
        { key: 'payer', label: 'Who pays', type: 'select', value: x?.payer ?? 'former_partner', options: PAYERS, info: HELP.arrangementPayer },
        { key: 'share', label: 'Your share if you split it (%)', type: 'number', value: x?.her_share_pct ?? 50, info: HELP.arrangementShare },
        {
          key: 'link',
          label: 'Linked bill or debt',
          type: 'select',
          info: HELP.arrangementLink,
          value: link,
          options: [['none', 'Not linked'], ...bills.map((c): [string, string] => [`cat:${c.id}`, `Bill: ${c.name} (${fmt(c.monthly_limit)})`]), ...data.debts.map((d): [string, string] => [`debt:${d.id}`, `Debt: ${d.name}`])],
        },
        { key: 'start', label: 'Started on', type: 'date', value: x?.start_date ?? today, info: HELP.arrangementStart },
        { key: 'notes', label: 'Notes (optional)', type: 'textarea', value: x?.notes, placeholder: 'What was agreed, and where it’s written down', maxLength: 500 },
      ],
      onSave: (v: FormValues) => {
        const title = String(v.title).trim().slice(0, 80)
        if (!title) return 'Add a short name.'
        const payer = PAYERS.find(([p]) => p === v.payer)?.[0] ?? 'former_partner'
        const share = Math.round(Number(v.share))
        if (payer === 'split' && !(share >= 0 && share <= 100)) return 'Your share should be between 0 and 100.'
        const start = String(v.start)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return 'Choose the date it started.'
        const [kind, id] = String(v.link).split(':')
        const patch = {
          title,
          payer,
          her_share_pct: payer === 'split' ? share : payer === 'me' ? 100 : 0,
          category_id: kind === 'cat' && bills.some((c) => c.id === id) ? id! : null,
          debt_id: kind === 'debt' && data.debts.some((d) => d.id === id) ? id! : null,
          start_date: start,
          notes: String(v.notes || '').slice(0, 500) || null,
        }
        if (x) change([{ kind: 'update', list: 'arrangements', id: x.id, patch }], { message: 'Saved' })
        else change([{ kind: 'insert', list: 'arrangements', row: { id: crypto.randomUUID(), ...patch } }], { message: 'Added' })
      },
      onDelete: x ? () => void change([{ kind: 'delete', list: 'arrangements', id: x.id }], { message: 'Removed' }) : undefined,
    })
  }

  const markPaid = (a: Arrangement) => change(markArrangementPaidOps(data, a.id, today), { message: `${a.title}: marked as paid this month` })

  return (
    <Card data-testid="arrangements">
      <Row>
        <h2>Arrangements</h2>
        <button type="button" className={btn('ghost', 'sm')} onClick={() => edit(null)}>
          Add
        </button>
      </Row>
      <Muted className="mt-1">Who pays what for now. Keep a copy of anything you agreed in writing.</Muted>

      {missing.map((a) => {
        const c = check(a.id)!
        return (
          <div key={a.id} className="mt-3">
            <Alert
              tone="warn"
              actions={
                <button type="button" className={btn('solid', 'sm')} onClick={() => markPaid(a)}>
                  It’s paid
                </button>
              }
              more={
                <Link to="/mona" state={{ ask: `My former partner agreed to pay ${c.linkedName ?? a.title}, but no payment shows this month. What should I do?` }} className={btn('ghost', 'sm')}>
                  What can I do?
                </Link>
              }
            >
              <p>
                <b>No payment shows for {c.linkedName ?? a.title} this month.</b> Your former partner agreed to pay it
                {c.amount !== null ? ` (${fmt(c.amount)}` : ''}
                {c.dueDate ? `${c.amount !== null ? ', ' : ' ('}due ${shortDate(c.dueDate)})` : c.amount !== null ? ')' : ''}. If it’s been paid, tap It’s paid.
              </p>
            </Alert>
          </div>
        )
      })}

      <List>
        {data.arrangements.length ? (
          data.arrangements.map((a) => {
            const c = check(a.id)
            const st = c ? STATE[c.state] : undefined
            return (
              <li key={a.id}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {a.title} {st && <Pill tone={st[1]}>{st[0]}</Pill>}
                  </div>
                  <div className="text-sm text-soft">
                    {payerText(a)}
                    {c?.linkedName ? ` · ${c.linkedName}` : ''} · since {shortDate(a.start_date)}
                  </div>
                  {a.notes && <div className="mt-0.5 text-sm break-words text-soft italic">{a.notes}</div>}
                  <DocLink docs={linked('arrangement_id', a.id)} />
                </div>
                <Amt>
                  {c?.amount != null ? `${fmt(c.amount)}/mo` : ''}
                  {c?.herPart != null && a.payer === 'split' && (
                    <span className="block text-xs font-normal text-soft">yours {fmt(roundMoney(c.herPart))}</span>
                  )}
                  <button type="button" className={smallLink} onClick={() => edit(a)} aria-label={`Edit ${a.title}`}>
                    Edit
                  </button>
                </Amt>
              </li>
            )
          })
        ) : (
          <li className="text-sm text-soft">Nothing added. For example: “He pays the car loan until the house is sold.”</li>
        )}
      </List>
    </Card>
  )
}
