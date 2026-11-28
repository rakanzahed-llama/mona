import type { ReactNode } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { AddSpendingButton, useSheets, type FormValues } from '~/components/Sheets'
import { PageLoading, useMoney } from '~/components/useMoney'
import { Amt, Big, Card, Disclaimer, Grid, Head, List, Muted, OwnerPill, Row, Stack, btn, smallLink } from '~/components/ui'
import { childCostBalance, roundMoney, type Owner } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { ordinal, todayIso } from '~/lib/dates'
import { useChange, type Row as DbRow } from '~/lib/household'

export const Route = createFileRoute('/_app/money')({
  head: () => ({ meta: [{ title: 'My financial life · Mona' }] }),
  component: Money,
})

type Income = DbRow<'income_sources'>
type Account = DbRow<'financial_accounts'>
type Debt = DbRow<'debts'>
type ChildCost = DbRow<'shared_child_costs'>

const OWNERS: [Owner, string][] = [
  ['mine', 'Mine'],
  ['joint', 'Joint'],
  ['former_partner', 'Former partner'],
]
const ACCOUNT_TYPES = ['checking', 'savings', 'retirement', 'investment', 'property', 'other'] as const
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const money = (v: unknown) => Math.max(0, roundMoney(Number(v) || 0))
const dayN = (v: unknown) => Math.min(28, Math.max(1, Math.round(Number(v)) || 1))
const asOwner = (v: unknown): Owner => (OWNERS.some(([o]) => o === v) ? (v as Owner) : 'mine')
const text = (v: unknown, max = 60) => String(v ?? '').slice(0, max)

function Money() {
  const { view, error } = useMoney()
  const { openForm } = useSheets()
  const { change } = useChange()
  if (!view) return <PageLoading error={error} />
  const { data, position: pos } = view
  const mine = <X extends { owner: Owner }>(xs: X[], o: Owner) => xs.filter((x) => x.owner === o)

  function editIncome(x: Income | null) {
    openForm({
      title: x ? 'Edit income' : 'Add income',
      sub: 'Money that comes in each month, after tax.',
      fields: [
        { key: 'name', label: 'Name', value: x?.name, placeholder: 'e.g. Salary' },
        { key: 'amount', label: 'Amount each month', type: 'number', value: x?.amount },
        { key: 'day', label: 'Usually arrives on day (1–28)', type: 'number', value: x?.pay_day ?? 1 },
        {
          key: 'kind',
          label: 'Type',
          type: 'select',
          value: x?.is_support ? 'support' : 'mine',
          options: [
            ['mine', 'My own income'],
            ['support', 'Support from a former partner'],
          ],
        },
      ],
      onSave: (v: FormValues) => {
        const name = text(v.name)
        if (!name) return 'Add a name.'
        if (!(Number(v.amount) > 0)) return 'Enter the monthly amount.'
        const support = v.kind === 'support'
        const patch = { name, amount: money(v.amount), pay_day: dayN(v.day), is_support: support, owner: (support ? 'former_partner' : 'mine') as Owner }
        if (x) change([{ kind: 'update', list: 'income', id: x.id, patch }], { message: 'Saved' })
        else change([{ kind: 'insert', list: 'income', row: { id: crypto.randomUUID(), ...patch } }], { message: 'Added' })
      },
      onDelete: x ? () => void change([{ kind: 'delete', list: 'income', id: x.id }], { message: 'Removed' }) : undefined,
    })
  }

  function editAccount(x: Account | null, owner: Owner = 'mine') {
    openForm({
      title: x ? 'Edit account' : 'Add an account',
      sub: 'Only accounts marked Mine count in your net position. Savings accounts marked Mine count toward your emergency fund.',
      fields: [
        { key: 'name', label: 'Name', value: x?.name, placeholder: 'e.g. Everyday checking' },
        { key: 'inst', label: 'Bank (optional)', value: x?.institution },
        { key: 'type', label: 'Type', type: 'select', value: x?.account_type ?? 'checking', options: ACCOUNT_TYPES.map((t) => [t, cap(t)]) },
        { key: 'bal', label: 'Balance or value', type: 'number', value: x?.balance },
        { key: 'owner', label: 'Whose is it', type: 'select', value: x?.owner ?? owner, options: OWNERS },
      ],
      onSave: (v) => {
        const name = text(v.name)
        if (!name) return 'Add a name.'
        const type = ACCOUNT_TYPES.find((t) => t === v.type) ?? 'other'
        const patch = { name, institution: text(v.inst) || null, account_type: type, balance: money(v.bal), owner: asOwner(v.owner), updated_at: new Date().toISOString() }
        if (x) change([{ kind: 'update', list: 'accounts', id: x.id, patch }], { message: 'Saved' })
        else change([{ kind: 'insert', list: 'accounts', row: { id: crypto.randomUUID(), ...patch } }], { message: 'Added' })
      },
      onDelete: x ? () => void change([{ kind: 'delete', list: 'accounts', id: x.id }], { message: 'Removed' }) : undefined,
    })
  }

  function editDebt(x: Debt | null, owner: Owner = 'mine') {
    openForm({
      title: x ? 'Edit debt' : 'Add a debt',
      sub: 'Minimum payments on debts marked Mine are included in your fixed bills.',
      fields: [
        { key: 'name', label: 'Name', value: x?.name, placeholder: 'e.g. Credit card' },
        { key: 'lender', label: 'Lender (optional)', value: x?.lender },
        { key: 'bal', label: 'Amount owed', type: 'number', value: x?.balance },
        { key: 'rate', label: 'Interest rate %', type: 'number', value: x?.interest_rate },
        { key: 'min', label: 'Minimum payment each month', type: 'number', value: x?.minimum_payment },
        { key: 'owner', label: 'Whose is it', type: 'select', value: x?.owner ?? owner, options: OWNERS },
      ],
      onSave: (v) => {
        const name = text(v.name)
        if (!name) return 'Add a name.'
        const rate = Number(v.rate)
        if (rate > 100) return 'Enter the interest rate as a percentage, like 19.9.'
        const patch = { name, lender: text(v.lender) || null, balance: money(v.bal), interest_rate: rate > 0 ? roundMoney(rate) : null, minimum_payment: money(v.min), owner: asOwner(v.owner), updated_at: new Date().toISOString() }
        if (x) change([{ kind: 'update', list: 'debts', id: x.id, patch }], { message: 'Saved' })
        else change([{ kind: 'insert', list: 'debts', row: { id: crypto.randomUUID(), ...patch } }], { message: 'Added' })
      },
      onDelete: x ? () => void change([{ kind: 'delete', list: 'debts', id: x.id }], { message: 'Removed' }) : undefined,
    })
  }

  function editChildCost(x: ChildCost | null) {
    openForm({
      title: x ? 'Edit shared cost' : 'Add a shared child cost',
      sub: 'Something for the children that you and your former partner split.',
      fields: [
        { key: 'name', label: 'What was it?', value: x?.name, placeholder: 'e.g. Swim lessons' },
        { key: 'amount', label: 'Full amount', type: 'number', value: x?.amount },
        { key: 'share', label: 'Your share (%)', type: 'number', value: x?.her_share_pct ?? data.profile.child_cost_share_pct },
        {
          key: 'paid',
          label: 'Who paid',
          type: 'select',
          value: x?.paid_by ?? 'me',
          options: [
            ['me', 'I paid'],
            ['former_partner', 'Former partner paid'],
          ],
        },
        {
          key: 'settled',
          label: 'Settled up?',
          type: 'select',
          value: x?.settled ? 'yes' : 'no',
          options: [
            ['no', 'Not yet'],
            ['yes', 'Yes, we’re square'],
          ],
        },
      ],
      onSave: (v) => {
        const name = text(v.name)
        if (!name) return 'Add a name.'
        if (!(Number(v.amount) > 0)) return 'Enter the amount.'
        const share = Math.round(Number(v.share))
        if (!(share >= 0 && share <= 100)) return 'Your share should be between 0 and 100.'
        const patch = { name, amount: money(v.amount), her_share_pct: share, paid_by: v.paid === 'former_partner' ? 'former_partner' : 'me', settled: v.settled === 'yes' }
        if (x) change([{ kind: 'update', list: 'childCosts', id: x.id, patch }], { message: 'Saved' })
        else change([{ kind: 'insert', list: 'childCosts', row: { id: crypto.randomUUID(), incurred_on: todayIso(), ...patch } }], { message: 'Added' })
      },
      onDelete: x ? () => void change([{ kind: 'delete', list: 'childCosts', id: x.id }], { message: 'Removed' }) : undefined,
    })
  }

  const edit = (on: () => void, label: string) => (
    <button type="button" className={smallLink} onClick={on} aria-label={label}>
      Edit
    </button>
  )
  const none = <li className="text-sm text-soft">Nothing added.</li>
  const add = (label: string, on: () => void) => (
    <button type="button" className={btn('ghost', 'sm', 'mt-2.5')} onClick={on}>
      {label}
    </button>
  )
  const accountLi = (a: Account) => (
    <li key={a.id}>
      <div>
        <div>{a.name}</div>
        <div className="text-sm text-soft">{a.institution ? `${a.institution} · ${cap(a.account_type)}` : cap(a.account_type)}</div>
      </div>
      <Amt>
        {fmt(a.balance)}
        <br />
        {edit(() => editAccount(a), `Edit ${a.name}`)}
      </Amt>
    </li>
  )
  const debtLi = (d: Debt) => (
    <li key={d.id}>
      <div>
        <div>{d.name}</div>
        <div className="text-sm text-soft">
          {d.lender || 'Debt'}
          {d.interest_rate ? ` · ${d.interest_rate}%` : ''} · min {fmt(d.minimum_payment)}/mo{d.note ? ` · ${d.note}` : ''}
        </div>
      </div>
      <Amt>
        {fmt(d.balance)}
        <br />
        {edit(() => editDebt(d), `Edit ${d.name}`)}
      </Amt>
    </li>
  )
  const list = (items: ReactNode[]) => <List>{items.length ? items : none}</List>

  const jointAccounts = mine(data.accounts, 'joint')
  const jointDebts = mine(data.debts, 'joint')
  const exAccounts = mine(data.accounts, 'former_partner')
  const exDebts = mine(data.debts, 'former_partner')
  const showChild = data.profile.shares_child_costs || data.childCosts.length > 0

  return (
    <>
      <Head title="My financial life" sub="Everything in one place, split by who owns it. Tap Edit to change anything you entered when you signed up." action={<AddSpendingButton />} />
      <Stack>
        <Card>
          <Row>
            <h2>Yours</h2>
            <OwnerPill owner="mine" />
          </Row>
          <Big>{fmt(pos.net)}</Big>
          <Muted>
            Your net position: {fmt(pos.assets)} you own minus {fmt(pos.debts)} you owe. Only items marked Mine count here.
          </Muted>
        </Card>

        <Grid>
          <Card>
            <h3>Money coming in</h3>
            {list(
              data.income.map((i) => {
                const received = data.receipts.some((r) => r.income_source_id === i.id)
                return (
                  <li key={i.id}>
                    <div>
                      <div>
                        {i.name} {i.owner !== 'mine' && <OwnerPill owner={i.owner} />}
                      </div>
                      <div className="text-sm text-soft">
                        Monthly · {ordinal(i.pay_day)}
                        {i.is_support ? (received ? ' · received' : ' · not received yet') : ''}
                      </div>
                    </div>
                    <Amt>
                      {fmt(i.amount)}
                      <br />
                      {edit(() => editIncome(i), `Edit ${i.name}`)}
                    </Amt>
                  </li>
                )
              }),
            )}
            {add('Add income', () => editIncome(null))}
          </Card>
          <Card>
            <h3>What you own</h3>
            {list(mine(data.accounts, 'mine').map(accountLi))}
            {add('Add an account', () => editAccount(null))}
          </Card>
        </Grid>

        <Grid>
          <Card>
            <h3>What you owe</h3>
            {list(mine(data.debts, 'mine').map(debtLi))}
            {add('Add a debt', () => editDebt(null))}
          </Card>
          {showChild ? (
            <Card>
              <h3>Shared child costs</h3>
              {list(
                data.childCosts.map((c) => {
                  const bal = childCostBalance({ amount: c.amount, herSharePct: c.her_share_pct, paidBy: c.paid_by === 'me' ? 'me' : 'former_partner', settled: c.settled })
                  return (
                    <li key={c.id}>
                      <div>
                        <div>{c.name}</div>
                        <div className="text-sm text-soft">
                          {c.her_share_pct}/{100 - c.her_share_pct} split · {c.paid_by === 'me' ? 'You paid' : 'Former partner paid'}
                          {c.settled ? ' · settled' : bal > 0 ? ` · they owe you ${fmt(bal)}` : bal < 0 ? ` · you owe ${fmt(-bal)}` : ''}
                        </div>
                      </div>
                      <Amt>
                        {fmt(c.amount)}
                        <br />
                        {edit(() => editChildCost(c), `Edit ${c.name}`)}
                      </Amt>
                    </li>
                  )
                }),
              )}
              {add('Add a shared cost', () => editChildCost(null))}
            </Card>
          ) : (
            <div />
          )}
        </Grid>

        <Card className="border-slate">
          <Row>
            <h2>Joint, tracked separately</h2>
            <OwnerPill owner="joint" />
          </Row>
          <p className="mt-1.5 mb-1 text-sm text-soft">Not counted in your {fmt(pos.net)}. How joint items are divided is settled in your separation agreement, not here.</p>
          <Grid className="mt-2">
            <div>
              <h3>Joint assets · {fmt(pos.jointAssets)}</h3>
              {list(jointAccounts.map(accountLi))}
              {add('Add joint account', () => editAccount(null, 'joint'))}
            </div>
            <div>
              <h3>Joint debts · {fmt(pos.jointDebts)}</h3>
              {list(jointDebts.map(debtLi))}
              {add('Add joint debt', () => editDebt(null, 'joint'))}
            </div>
          </Grid>
        </Card>

        {(exAccounts.length > 0 || exDebts.length > 0) && (
          <Card>
            <Row>
              <h2>Former partner’s</h2>
              <OwnerPill owner="former_partner" />
            </Row>
            <p className="mt-1.5 mb-1 text-sm text-soft">For your records only. Not counted anywhere.</p>
            <List>
              {exAccounts.map(accountLi)}
              {exDebts.map(debtLi)}
            </List>
          </Card>
        )}
      </Stack>
      <Disclaimer />
    </>
  )
}
