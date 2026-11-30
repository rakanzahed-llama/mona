import { useSheets, type FormValues } from '~/components/Sheets'
import { Amt, Card, List, Muted, Row, btn, smallLink } from '~/components/ui'
import { childCostLedger, roundMoney, type IsoDate } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { HELP } from '~/lib/field-help'
import { shortDate } from '~/lib/dates'
import { useChange, type HouseholdData, type Row as DbRow } from '~/lib/household'
import { toChildCosts } from '~/lib/household-data'
import { DocLink, useLinkedDocs } from './DocLink'

type ChildCost = DbRow<'shared_child_costs'>

const owedText = (n: number) => (n > 0 ? `They owe you ${fmt(n)}` : n < 0 ? `You owe ${fmt(-n)}` : 'You’re square')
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
      <h3>Shared child costs</h3>
      <div className={`mt-1 text-[22px] font-semibold tabular-nums ${ledger.net < 0 ? 'text-amber' : ''}`} data-testid="owed-balance">
        {owedText(ledger.net)}
      </div>
      <Muted>Running balance of shared costs and payments between you. Settled items don’t count.</Muted>
      <List>
        {newestFirst.length ? (
          newestFirst.map(({ item, change: effect, running }) => {
            const row = data.childCosts.find((c) => c.id === item.id)!
            const repay = item.kind === 'repayment'
            return (
              <li key={item.id}>
                <div className="min-w-0">
                  <div>{repay ? (item.paidBy === 'me' ? 'You paid them' : 'They paid you') : item.name}</div>
                  <div className="text-sm text-soft">
                    {shortDate(item.date)}
                    {repay ? (item.name ? ` · ${item.name}` : '') : ` · ${item.paidBy === 'me' ? 'you paid' : 'they paid'} · your share ${item.herSharePct}%`}
                    {item.settled ? ' · settled' : effect !== 0 ? ` · balance ${running >= 0 ? '+' : '−'}${fmt(Math.abs(running))}` : ''}
                    <DocLink docs={linked('child_cost_id', item.id)} />
                  </div>
                </div>
                <Amt>
                  {fmt(item.amount)}
                  <br />
                  <button type="button" className={smallLink} onClick={() => (repay ? editPayment(row) : editCost(row))} aria-label={`Edit ${repay ? 'payment' : item.name}`}>
                    Edit
                  </button>
                </Amt>
              </li>
            )
          })
        ) : (
          <li className="text-sm text-soft">Nothing added.</li>
        )}
      </List>
      <Row className="mt-2.5 justify-start">
        <button type="button" className={btn('ghost', 'sm')} onClick={() => editCost(null)}>
          Add a shared cost
        </button>
        <button type="button" className={btn('plain', 'sm')} onClick={() => editPayment(null)}>
          Record a payment between you
        </button>
      </Row>
    </Card>
  )
}
