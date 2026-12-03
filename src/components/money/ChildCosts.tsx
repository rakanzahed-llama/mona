import { useSheets, type FormValues } from '~/components/Sheets'
import { Card, ItemRow, Pill, btn } from '~/components/ui'
import { childCostLedger, roundMoney, type IsoDate } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { HELP } from '~/lib/field-help'
import { shortDate } from '~/lib/dates'
import { useChange, type HouseholdData, type Row as DbRow } from '~/lib/household'
import { toChildCosts } from '~/lib/household-data'
import { DocLink, useLinkedDocs } from './DocLink'

type ChildCost = DbRow<'shared_child_costs'>

const owedLabel = (n: number) => (n > 0 ? 'Your former partner owes you' : n < 0 ? 'You owe your former partner' : 'Shared costs')
const isDate = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))

/** Shared child costs and payments between them, with a running "owed to you / you owe" balance. */
export function ChildCosts({ data, today }: { data: HouseholdData; today: IsoDate }) {
  const { change } = useChange()
  const { openForm } = useSheets()
  const ledger = childCostLedger(toChildCosts(data))
  const linked = useLinkedDocs()
  const newestFirst = [...ledger.entries].reverse()

  function editCost(x: ChildCost | null) {
    openForm({
      title: x ? 'Edit shared cost' : 'Add a shared child cost',
      sub: 'Something for the children that you and your former partner split.',
      fields: [
        { key: 'name', label: 'What was it?', value: x?.name, placeholder: 'e.g. Swim lessons' },
        { key: 'amount', label: 'Full amount', type: 'number', value: x?.amount },
        { key: 'share', label: 'Your share (%)', type: 'number', value: x?.her_share_pct ?? data.profile.child_cost_share_pct, info: HELP.childShare },
        {
          key: 'paid',
          label: 'Who paid',
          type: 'select',
          info: HELP.childPaid,
          value: x?.paid_by ?? 'me',
          options: [
            ['me', 'I paid'],
            ['former_partner', 'Former partner paid'],
          ],
        },
        { key: 'on', label: 'Date', type: 'date', value: x?.incurred_on ?? today },
        {
          key: 'settled',
          label: 'Settled up?',
          type: 'select',
          info: HELP.childSettled,
          value: x?.settled ? 'yes' : 'no',
          options: [
            ['no', 'Not yet'],
            ['yes', 'Yes, we’re square on this one'],
          ],
        },
      ],
      onSave: (v: FormValues) => {
        const name = String(v.name).trim().slice(0, 60)
        if (!name) return 'Add a name.'
        if (!(Number(v.amount) > 0)) return 'Enter the amount.'
        const share = Math.round(Number(v.share))
        if (!(share >= 0 && share <= 100)) return 'Your share should be between 0 and 100.'
        if (!isDate(v.on)) return 'Choose the date.'
        const patch = { name, amount: roundMoney(Number(v.amount)), her_share_pct: share, paid_by: v.paid === 'former_partner' ? 'former_partner' : 'me', settled: v.settled === 'yes', incurred_on: String(v.on), kind: 'cost' }
        if (x) change([{ kind: 'update', list: 'childCosts', id: x.id, patch }], { message: 'Saved' })
        else change([{ kind: 'insert', list: 'childCosts', row: { id: crypto.randomUUID(), ...patch } }], { message: 'Added' })
      },
      onDelete: x ? () => void change([{ kind: 'delete', list: 'childCosts', id: x.id }], { message: 'Removed' }) : undefined,
    })
  }

  function editPayment(x: ChildCost | null) {
    openForm({
      title: x ? 'Edit payment' : 'Record a payment between you',
      sub: 'Money one of you paid the other to settle up shared costs.',
      fields: [
        {
          key: 'paid',
          label: 'Who paid whom',
          type: 'select',
          info: HELP.childPayment,
          value: x?.paid_by ?? (ledger.net < 0 ? 'me' : 'former_partner'),
          options: [
            ['former_partner', 'My former partner paid me'],
            ['me', 'I paid my former partner'],
          ],
        },
        { key: 'amount', label: 'Amount', type: 'number', value: x?.amount ?? (Math.abs(ledger.net) || undefined) },
        { key: 'on', label: 'Date', type: 'date', value: x?.incurred_on ?? today },
        { key: 'name', label: 'Note (optional)', value: x?.name, placeholder: 'e.g. Bank transfer for October' },
      ],
      onSave: (v: FormValues) => {
        if (!(Number(v.amount) > 0)) return 'Enter the amount.'
        if (!isDate(v.on)) return 'Choose the date.'
        const patch = { name: String(v.name).trim().slice(0, 60), amount: roundMoney(Number(v.amount)), her_share_pct: 50, paid_by: v.paid === 'me' ? 'me' : 'former_partner', settled: false, incurred_on: String(v.on), kind: 'repayment' }
        if (x) change([{ kind: 'update', list: 'childCosts', id: x.id, patch }], { message: 'Saved' })
        else change([{ kind: 'insert', list: 'childCosts', row: { id: crypto.randomUUID(), ...patch } }], { message: 'Payment recorded' })
      },
      onDelete: x ? () => void change([{ kind: 'delete', list: 'childCosts', id: x.id }], { message: 'Removed' }) : undefined,
    })
  }

  return (
    <Card data-testid="child-costs">
      <p className="text-base text-soft">{owedLabel(ledger.net)}</p>
      <p className={`soft text-[44px] leading-[1.1] ${ledger.net < 0 ? 'text-amber' : ''}`} data-testid="owed-balance">
        {ledger.net === 0 ? 'You’re square' : fmt(Math.abs(ledger.net))}
      </p>
      <p className="mt-1 text-sm text-soft">A running balance of what you’ve shared and paid each other. Settled items don’t count.</p>
      <div className="mt-2 [&>*+*]:border-t [&>*+*]:border-line">
        {newestFirst.length ? (
          newestFirst.map(({ item, change: effect }) => {
            const row = data.childCosts.find((c) => c.id === item.id)!
            const repay = item.kind === 'repayment'
            const docs = linked('child_cost_id', item.id)
            const theirs = 100 - item.herSharePct
            return (
              <ItemRow
                key={item.id}
                onClick={() => (repay ? editPayment(row) : editCost(row))}
                label={`Edit ${repay ? 'payment' : item.name}`}
                title={repay ? (item.paidBy === 'me' ? 'You paid them' : 'They paid you') : item.name}
                sub={
                  repay
                    ? `${fmt(item.amount)} · ${shortDate(item.date)}${item.name ? ` · ${item.name}` : ''}`
                    : `${fmt(item.amount)} · ${item.paidBy === 'me' ? 'you paid' : 'they paid'} · ${item.herSharePct === 50 ? 'split 50/50' : item.paidBy === 'me' ? `they pay ${theirs}%` : `you pay ${item.herSharePct}%`} · ${shortDate(item.date)}`
                }
                right={item.settled ? <Pill tone="quiet">Settled</Pill> : <span className="font-normal">{effect > 0 ? '+' : effect < 0 ? '−' : ''}{fmt(Math.abs(effect))}</span>}
              >
                {docs.length > 0 && <DocLink docs={docs} />}
              </ItemRow>
            )
          })
        ) : (
          <p className="py-3 text-[15px] text-soft">Nothing added yet. Add something you paid for the children, like a school trip or the dentist.</p>
        )}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className={btn('ghost', 'sm', 'px-2')} onClick={() => editCost(null)}>
          Add a cost
        </button>
        <button type="button" className={btn('ghost', 'sm', 'px-2')} onClick={() => editPayment(null)}>
          {ledger.net < 0 ? 'I paid them' : 'They paid me'}
        </button>
      </div>
    </Card>
  )
}
