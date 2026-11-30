import { createFileRoute } from '@tanstack/react-router'
import { AddSpendingButton, useSheets, type FormValues } from '~/components/Sheets'
import { PageLoading, useMoney } from '~/components/useMoney'
import { Alert, Bar, Card, Disclaimer, Head, OwnerPill, Pill, Row, Stack, btn, smallLink } from '~/components/ui'
import { fullBillAmount, paceStatus, planShortfallMessage, roundMoney, shortfallWarning, sumMoney, type Bucket } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { HELP } from '~/lib/field-help'
import { monthName, ordinal } from '~/lib/dates'
import { useChange, type Row as DbRow } from '~/lib/household'

export const Route = createFileRoute('/_app/budget')({
  head: () => ({ meta: [{ title: 'Budget · Mona' }] }),
  component: Budget,
})

type Cat = DbRow<'budget_categories'>
const NOUN: Record<Bucket, string> = { fixed: 'fixed bill', variable: 'essential', flexible: 'flexible category' }
const dayN = (v: number) => Math.min(28, Math.max(1, Math.round(v) || 1))

function Budget() {
  const { view, error } = useMoney()
  const { openForm } = useSheets()
  const { change } = useChange()
  if (!view) return <PageLoading error={error} />
  const { data, today, spending: s } = view
  const p = s.plan
  const spentOf = (id: string) => s.categories.find((c) => c.categoryId === id)

  const segments: [string, number, string][] = [
    ['Fixed essentials', p.fixed, 'var(--slate)'],
    ['Variable essentials', p.variable, 'var(--sand)'],
    ['Savings', p.savings, 'var(--sage)'],
    ['Flexible', Math.max(0, p.flexibleAllowance), 'var(--amber)'],
  ]

  function setLimit(c: Cat, value: number) {
    const v = Math.max(0, roundMoney(value))
    if (v === c.monthly_limit) return
    change([{ kind: 'update', list: 'categories', id: c.id, patch: { monthly_limit: v } }], { message: `${c.name} set to ${fmt(v)}` })
  }

  function edit(c: Cat | null, bucket: Bucket) {
    const b = c?.bucket ?? bucket
    const auto = c?.system_key === 'debt_minimums'
    const fields = [
      { key: 'name', label: 'Name', value: c?.name, placeholder: b === 'fixed' ? 'e.g. Childcare' : b === 'variable' ? 'e.g. Pet food' : 'e.g. Hobbies' },
      ...(auto ? [] : [{ key: 'limit', label: b === 'fixed' ? 'Amount each month' : 'Monthly limit', type: 'number' as const, value: c?.monthly_limit, info: b === 'fixed' ? HELP.fixedAmount : HELP.monthlyLimit }]),
      ...(b === 'fixed' ? [{ key: 'due', label: 'Due on day (1–28)', type: 'number' as const, value: c?.due_day ?? 1, info: HELP.dueDay }] : []),
    ]
    openForm({
      title: c ? `Edit ${c.name}` : `Add a ${NOUN[b]}`,
      sub: auto
        ? 'This is the total of the minimum payments on your own debts. Change it on My financial life.'
        : b === 'flexible'
          ? 'Flexible categories share your flexible money. Adding one doesn’t create new money.'
          : b === 'fixed'
            ? 'Fixed bills are set aside before flexible money.'
            : 'Essentials are set aside before flexible money.',
      fields,
      onSave: (v: FormValues) => {
        const name = String(v.name).slice(0, 60)
        if (!name) return 'Add a name.'
        const patch: Partial<Cat> = { name }
        if (!auto) patch.monthly_limit = Math.max(0, roundMoney(Number(v.limit)))
        if (b === 'fixed') patch.due_day = dayN(Number(v.due))
        if (c) change([{ kind: 'update', list: 'categories', id: c.id, patch }], { message: 'Saved' })
        else {
          const order = Math.max(0, ...data.categories.filter((x) => x.bucket === b).map((x) => x.sort_order)) + 1
          change([{ kind: 'insert', list: 'categories', row: { id: crypto.randomUUID(), bucket: b, owner: 'mine', sort_order: order, ...patch } }], { message: 'Added' })
        }
      },
      onDelete:
        c && !auto
          ? () => {
              if (c.bucket !== 'fixed' && (spentOf(c.id)?.spent ?? 0) > 0) return 'This category has spending logged this month, so it can’t be removed yet.'
              if (c.bucket !== 'fixed' && data.categories.filter((x) => x.bucket !== 'fixed').length < 2) return 'You need at least one spending category.'
              change([{ kind: 'delete', list: 'categories', id: c.id }], { message: 'Removed' })
            }
          : undefined,
    })
  }

  function group(b: Bucket, title: string, sub: string) {
    const cs = data.categories.filter((c) => c.bucket === b)
    const total = sumMoney(cs.map((c) => c.monthly_limit))
    const spent = sumMoney(cs.map((c) => spentOf(c.id)?.spent ?? 0))
    return (
      <Card>
        <Row>
          <h2>{title}</h2>
          <span className="text-sm text-soft">
            {fmt(spent)} of {fmt(total)}
          </span>
        </Row>
        <p className="mt-1 mb-1.5 text-sm text-soft">{sub}</p>
        {cs.map((c) => {
          const cs2 = spentOf(c.id)
          const sp = cs2?.spent ?? 0
          const st = paceStatus(sp, c.monthly_limit, today)
          const paid = c.monthly_limit > 0 && sp >= c.monthly_limit
          const auto = c.system_key === 'debt_minimums'
          return (
            <div key={c.id} className="grid items-center gap-x-4 gap-y-1 border-t border-line py-3.5 first-of-type:border-t-0 sm:grid-cols-[minmax(0,1fr)_120px]">
              <div>
                <Row>
                  <span>
                    {c.name} {c.owner !== 'mine' && <OwnerPill owner={c.owner} />}
                    <button type="button" className={`${smallLink} ml-2`} onClick={() => edit(c, b)} aria-label={`Edit ${c.name}`}>
                      Edit
                    </button>
                  </span>
                  {b === 'fixed' ? (
                    <Pill tone={paid ? 'ok' : 'warn'}>{paid ? 'Paid' : `Due ${ordinal(c.due_day ?? 1)}`}</Pill>
                  ) : (
                    <Pill tone={st === 'ahead' ? 'warn' : st}>{st === 'ok' ? 'On track' : st === 'ahead' ? 'Ahead of pace' : 'Over'}</Pill>
                  )}
                </Row>
                {b !== 'fixed' && <Bar spent={sp} limit={c.monthly_limit} today={today} pace />}
                <div className="text-sm text-soft">
                  {b === 'fixed'
                    ? c.split_pct
                      ? `Your ${c.split_pct}% share of ${fmt(fullBillAmount(c.monthly_limit, c.split_pct))}`
                      : auto
                        ? 'Updates from the minimums on your debts'
                        : `Due on the ${ordinal(c.due_day ?? 1)} each month`
                    : `${fmt(sp)} spent · ${fmt(cs2?.left ?? c.monthly_limit)} left`}
                </div>
              </div>
              <div className="flex items-center gap-1 sm:justify-self-end">
                <span className="text-sm text-soft">$</span>
                {auto ? (
                  <span className="min-w-[92px] px-2.5 text-right font-semibold">{c.monthly_limit.toLocaleString('en-US')}</span>
                ) : (
                  <input
                    key={c.monthly_limit}
                    type="number"
                    min={0}
                    step={10}
                    inputMode="numeric"
                    defaultValue={c.monthly_limit}
                    aria-label={`Monthly limit for ${c.name}`}
                    className="min-h-10 w-[92px] rounded-[10px] border border-line bg-bg px-2.5 py-1.5 text-right text-base"
                    onBlur={(e) => setLimit(c, Number(e.currentTarget.value))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                  />
                )}
              </div>
            </div>
          )
        })}
        {cs.length === 0 && <p className="py-2.5 text-sm text-soft">None yet.</p>}
        <button type="button" className={btn('ghost', 'sm', 'mt-2.5')} onClick={() => edit(null, b)}>
          {b === 'fixed' ? 'Add a bill' : b === 'variable' ? 'Add an essential' : 'Add a category'}
        </button>
      </Card>
    )
  }

  const gap = p.flexibleOverAssigned
  return (
    <>
      <Head title="Budget" sub={`Every dollar of ${monthName(today)}’s income has one job. Change any limit, or tap Edit to rename or remove.`} action={<AddSpendingButton />} />
      <Stack>
        <Card>
          <h2>{fmt(p.income)} income this month</h2>
          {p.income > 0 && (
            <div className="mt-3.5 mb-3 flex h-[46px] overflow-hidden rounded-[12px]" aria-hidden="true">
              {segments.map(([l, v, c]) => (
                <div key={l} className="flex items-center overflow-hidden px-2.5 text-[13px] font-semibold whitespace-nowrap text-[light-dark(#fff,#111)]" style={{ flex: Math.max(0, v), background: c }} title={`${l}: ${fmt(v)}`}>
                  {v / p.income > 0.12 ? fmt(v) : ''}
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-x-[18px] gap-y-1.5 text-sm">
            {segments.map(([l, v, c]) => (
              <span key={l} className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-[3px]" style={{ background: c }} />
                {l} {fmt(v)}
              </span>
            ))}
          </div>
          <p className="mt-2.5 text-sm text-soft">
            Flexible = income − essentials − savings: {fmt(p.income)} − {fmt(p.essentials)} − {fmt(p.savings)} = <b className="text-ink">{fmt(p.flexibleAllowance)}</b>. Each transaction only reduces its own bucket.
          </p>
          {shortfallWarning(p) && (
            <div className="mt-3.5">
              <Alert tone="over">
                <p>{planShortfallMessage(shortfallWarning(p)!, fmt)}</p>
              </Alert>
            </div>
          )}
          {gap > 0 && p.flexibleAllowance >= 0 && (
            <div className="mt-3.5">
              <Alert>
                <p>
                  Your flexible categories add up to {fmt(p.flexiblePlanned)}, {fmt(gap)} more than the {fmt(p.flexibleAllowance)} available. Lower one of them so the plan balances.
                </p>
              </Alert>
            </div>
          )}
          {gap < 0 && <p className="mt-2 text-sm text-soft">{fmt(-gap)} of flexible money isn’t assigned to a category yet.</p>}
        </Card>
        {group('fixed', 'Fixed essentials', 'Rent, utilities, insurance, subscriptions and minimum debt payments.')}
        {group('variable', 'Variable essentials', 'Needed every month, but the amount moves.')}
        {group('flexible', 'Flexible spending', 'The part you choose. This is what “left to spend” tracks.')}
      </Stack>
      <Disclaimer />
    </>
  )
}
