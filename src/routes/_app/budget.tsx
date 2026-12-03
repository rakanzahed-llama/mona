import type { ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useSheets, type FormValues } from '~/components/Sheets'
import { Icon } from '~/components/Icon'
import { PageLoading, useMoney } from '~/components/useMoney'
import { Alert, Bar, Card, Disclaimer, GroupLabel, Head, OwnerPill, Pill, Row, Stack, btn, smallLink } from '~/components/ui'
import { daysLeftInMonth, fullBillAmount, monthStart, paceStatus, planShortfallMessage, roundMoney, shortfallWarning, sumMoney, type Bucket } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { HELP } from '~/lib/field-help'
import { monthName, ordinal, shortDate } from '~/lib/dates'
import { useChange, type Row as DbRow } from '~/lib/household'

export const Route = createFileRoute('/_app/budget')({
  head: () => ({ meta: [{ title: 'My month · Mona' }] }),
  component: Budget,
})

type Cat = DbRow<'budget_categories'>
const NOUN: Record<Bucket, string> = { fixed: 'fixed bill', variable: 'essential', flexible: 'flexible category' }
const dayN = (v: number) => Math.min(28, Math.max(1, Math.round(v) || 1))

function Budget() {
  const { view, error } = useMoney()
  const { openForm, openAddSpending } = useSheets()
  const { change } = useChange()
  if (!view) return <PageLoading error={error} />
  const { data, today, spending: s } = view
  const p = s.plan
  const spentOf = (id: string) => s.categories.find((c) => c.categoryId === id)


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
        ? 'This is the total of the minimum payments on your own debts. To change it, open What’s mine and tap the debt.'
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
      <Card id={`plan-${b}`} className="scroll-mt-20">
        <Row>
          <h3>{title}</h3>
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
                    className="min-h-11 w-[96px] rounded-[14px] border border-line bg-bg px-3 py-1.5 text-right text-base"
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
  const daysLeft = daysLeftInMonth(today)
  const pace = paceStatus(s.flexibleSpent, p.flexibleAllowance, today)
  const paceLine = p.flexibleAllowance < 0 ? 'Your plan needs a change before there’s money to spend freely.' : pace === 'ok' ? 'Right on pace. Nicely done.' : pace === 'ahead' ? 'A little ahead of pace. Going gently for a few days will help the month last.' : 'This month ran over. Your bills and essentials are still set aside.'
  const bills = data.categories.filter((c) => c.bucket === 'fixed' && c.monthly_limit > 0)
  const billsPaid = bills.filter((c) => (spentOf(c.id)?.spent ?? 0) >= c.monthly_limit).length
  const variable = s.categories.filter((c) => c.bucket === 'variable')
  const varSpent = sumMoney(variable.map((c) => c.spent))
  const varLimit = sumMoney(variable.map((c) => c.limit))
  const varLeft = sumMoney(variable.map((c) => Math.max(0, c.left)))
  const goals = data.goals.filter((g) => g.monthly_contribution > 0)
  const catName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? 'Spending'
  const recent = data.transactions.filter((t) => t.spent_on >= monthStart(today)).slice(0, 8)

  const summaryRow = (to: string, title: string, sub: ReactNode, amount: string) => (
    <a href={to} className="flex min-h-[56px] items-center gap-3 py-3 text-ink no-underline">
      <span className="min-w-0 flex-1">
        <span className="block text-base">{title}</span>
        <span className="block text-sm text-soft">{sub}</span>
      </span>
      <span className="text-base font-semibold whitespace-nowrap">{amount}</span>
      <span className="text-dashed">
        <Icon name="chevron" size={16} strokeWidth={2} />
      </span>
    </a>
  )

  return (
    <>
      <Head title="My month" sub={`${monthName(today)} · ${daysLeft} day${daysLeft === 1 ? '' : 's'} to go`} />
      <Stack className="max-w-[640px]">
        <Card className="rounded-[28px] px-[22px]" data-testid="month-hero">
          <p className="text-base text-soft">Free to spend this month</p>
          <div className="flex flex-wrap items-baseline gap-2">
            <p className="soft text-[48px] leading-[1.1]">{fmt(s.leftThisMonth)}</p>
            <p className="text-base text-soft">of {fmt(Math.max(0, p.flexibleAllowance))}</p>
          </div>
          <Bar spent={s.flexibleSpent} limit={p.flexibleAllowance} today={today} pace />
          <p className="text-[15px] text-sage-dark">{paceLine}</p>
        </Card>

        {shortfallWarning(p) && (
          <Alert tone="over">
            <p>{planShortfallMessage(shortfallWarning(p)!, fmt)}</p>
          </Alert>
        )}
        {gap > 0 && p.flexibleAllowance >= 0 && (
          <Alert>
            <p>
              Your everyday choices add up to {fmt(p.flexiblePlanned)}, {fmt(gap)} more than the {fmt(p.flexibleAllowance)} available. Lower one of them so the plan balances.
            </p>
          </Alert>
        )}

        <div className="rounded-[26px] bg-card px-5 py-1.5 shadow-card [&>*+*]:border-t [&>*+*]:border-line">
          {summaryRow('#plan-fixed', 'Bills', `${billsPaid} of ${bills.length} paid${p.flexibleAllowance >= 0 ? ' · all covered' : ''}`, fmt(p.fixed))}
          {summaryRow(
            '#plan-variable',
            'Groceries and transport',
            <>
              <span className="mt-1.5 mb-1 block max-w-[180px]">
                <span className="relative block h-2 rounded-full bg-track">
                  <i className="absolute inset-y-0 left-0 rounded-full bg-peach-bar" style={{ width: `${Math.min(100, varLimit > 0 ? (varSpent / varLimit) * 100 : 0)}%` }} />
                </span>
              </span>
              {fmt(varSpent)} of {fmt(varLimit)}
            </>,
            `${fmt(varLeft)} left`,
          )}
          {summaryRow('#plan-flexible', 'Everyday choices', `${fmt(s.flexibleSpent)} spent so far`, fmt(Math.max(0, p.flexibleAllowance)))}
          <Link to="/goals" className="flex min-h-[56px] items-center gap-3 py-3 text-ink no-underline">
            <span className="min-w-0 flex-1">
              <span className="block text-base">Saving for your goals</span>
              <span className="block text-sm text-soft">{goals.length ? goals.map((g) => `${g.is_emergency_fund ? 'Cushion' : g.title} ${fmt(g.monthly_contribution)}`).join(' · ') : 'Nothing set aside each month yet'}</span>
            </span>
            <span className="text-base font-semibold">{fmt(p.savings)}</span>
            <span className="text-dashed">
              <Icon name="chevron" size={16} strokeWidth={2} />
            </span>
          </Link>
        </div>

        <p className="px-1 text-[15px] text-soft">
          Money in, minus bills and essentials, minus saving, is what you can spend freely: {fmt(p.income)} − {fmt(p.essentials)} − {fmt(p.savings)} = <b className="text-ink">{fmt(p.flexibleAllowance)}</b>. Each thing you buy only comes out of its own part of the plan.
        </p>

        <h2 className="mt-2">Recent spending</h2>
        <div className="rounded-[26px] bg-card px-5 py-1 shadow-card [&>*+*]:border-t [&>*+*]:border-line" data-testid="recent-spending">
          {recent.map((t) => (
            <div key={t.id} className="flex min-h-[52px] items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-base">{t.note || catName(t.category_id)}</span>
                <span className="block text-sm text-soft">
                  {catName(t.category_id)} · {t.spent_on === today ? 'Today' : shortDate(t.spent_on)}
                  {t.source === 'bank' || t.source === 'csv' ? ' · from bank' : ''}
                </span>
              </span>
              <span className="text-base whitespace-nowrap">{fmt(t.amount)}</span>
            </div>
          ))}
          {recent.length === 0 && <p className="py-3.5 text-[15px] text-soft">Nothing yet this month. When you buy something, tap I spent something.</p>}
        </div>
        <button type="button" className={btn('solid', 'md', 'w-full text-[17px]')} onClick={() => openAddSpending()}>
          I spent something
        </button>

        <GroupLabel className="mt-4">Your plan for {monthName(today)}</GroupLabel>
        <p className="-mt-2 px-1 text-[15px] text-soft">Change any amount here. Tap Edit to rename or remove something.</p>
        {group('fixed', 'Bills', 'Rent, utilities, insurance, subscriptions and minimum debt payments. Set aside first.')}
        {group('variable', 'Groceries and transport', 'Needed every month, but the amount moves.')}
        {group('flexible', 'Everyday choices', 'Eating out, clothes, gifts and fun. This is what “free to spend” tracks.')}
        {gap < 0 && <p className="px-1 text-sm text-soft">{fmt(-gap)} of your free-to-spend money isn’t given to a category yet.</p>}
      </Stack>
      <Disclaimer />
    </>
  )
}
