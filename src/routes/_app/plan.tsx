import { useState, type ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { PlusGate } from '~/components/PlusGate'
import { PageLoading, useMoney } from '~/components/useMoney'
import { Alert, Card, Disclaimer, Field, Head, Muted, Pill, Stack, btn, inputCls, parseAmount } from '~/components/ui'
import { lookAhead, planShortfallMessage, shortfallWarning, spendableBalance, whatIf, type LookAheadWeek, type WhatIfChanges } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { duration, shortDate } from '~/lib/dates'
import { HELP } from '~/lib/field-help'

export const Route = createFileRoute('/_app/plan')({
  head: () => ({ meta: [{ title: 'Plan ahead · Mona' }] }),
  component: PlanAhead,
})

function PlanAhead() {
  return (
    <>
      <Head title="Plan ahead" sub="See the next three months, and try out a big decision before you make it." />
      <PlusGate feature="Plan ahead">
        <PlanTools />
      </PlusGate>
      <Disclaimer />
    </>
  )
}

function PlanTools() {
  const { view, error } = useMoney()
  if (!view) return <PageLoading error={error} />
  return (
    <Stack>
      <LookAheadCard key={view.today} />
      <WhatIfCard />
    </Stack>
  )
}

// ---------------------------------------------------------------- look ahead

function LookAheadCard() {
  const { view } = useMoney()
  const { h, today } = view!
  const own = spendableBalance(h.accounts)
  const [startText, setStartText] = useState(String(own))
  const [open, setOpen] = useState<string | null>(null)
  const start = startText.trim() === '' ? 0 : parseAmount(startText)
  const la = lookAhead(h, today, start)

  return (
    <Card data-testid="look-ahead">
      <h2>The next three months</h2>
      <Muted className="mt-1.5">Pay and support on the days they usually arrive, bills on their due days, savings on the 1st, and everyday spending spread evenly at your planned pace.</Muted>
      <div className="mt-3 max-w-[260px]">
        <Field label="Starting from" htmlFor="la-start" info="What you have to spend from today: usually your everyday account. Mona starts with your own checking accounts; change it if you like." hint={own ? undefined : 'Add your checking account on My financial life to start from it.'}>
          <input id="la-start" className={inputCls} type="number" inputMode="decimal" step="any" value={startText} onChange={(e) => setStartText(e.target.value)} />
        </Field>
      </div>

      {la.firstShortDate ? (
        <Alert tone="warn">
          <p>
            <b>Money looks tight around {shortDate(la.firstShortDate)}.</b> On this plan, your balance could dip below $0 then. Lowest point: {fmt(la.lowest)}. Moving a bill’s date, spending a little less that week, or talking to the
            company early can help.
          </p>
        </Alert>
      ) : (
        <Alert tone="ok">
          <p>
            <b>On this plan, your balance stays above $0.</b> The lowest point is {fmt(la.lowest)}.
          </p>
        </Alert>
      )}

      <ul className="m-0 mt-3 list-none p-0">
        {la.weeks.map((w) => (
          <WeekRow key={w.start} w={w} open={open === w.start} onToggle={() => setOpen((x) => (x === w.start ? null : w.start))} />
        ))}
      </ul>
      <Muted className="mt-3">A projection from your plan, not a promise. Support only counts if it arrives.</Muted>
    </Card>
  )
}

function WeekRow({ w, open, onToggle }: { w: LookAheadWeek; open: boolean; onToggle: () => void }) {
  const out = w.bills + w.everyday + w.saving
  return (
    <li className="border-t border-line first:border-t-0">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-12 w-full items-center justify-between gap-3 py-2.5 text-left">
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-1.5 font-semibold">
            {shortDate(w.start)} to {shortDate(w.end)} {w.tight && <Pill tone="over">Tight</Pill>}
          </span>
          <span className="block text-sm text-soft">
            {w.moneyIn > 0 ? `In ${fmt(w.moneyIn)} · ` : ''}Out {fmt(out)}
          </span>
        </span>
        <span className={`flex-none text-right font-semibold tabular-nums ${w.endBalance < 0 ? 'text-rose' : ''}`}>{fmt(w.endBalance)}</span>
      </button>
      {open && (
        <div className="mb-3 rounded-[12px] bg-bg px-3 py-2 text-sm">
          {w.events.map((e, i) => (
            <div key={i} className="flex justify-between gap-3 py-1">
              <span>
                {shortDate(e.date)} · {e.name}
                {e.kind === 'support' ? ' (if it arrives)' : ''}
              </span>
              <span className={`whitespace-nowrap tabular-nums ${e.amount > 0 ? 'text-sage' : ''}`}>
                {e.amount > 0 ? '+' : '−'}
                {fmt(Math.abs(e.amount))}
              </span>
            </div>
          ))}
          <div className="flex justify-between gap-3 py-1 text-soft">
            <span>Everyday spending at your pace</span>
            <span className="tabular-nums">−{fmt(w.everyday)}</span>
          </div>
          <div className="flex justify-between gap-3 border-t border-line py-1 font-semibold">
            <span>Lowest this week</span>
            <span className="tabular-nums">{fmt(w.lowest)}</span>
          </div>
        </div>
      )}
    </li>
  )
}

// ---------------------------------------------------------------- what if

function WhatIfCard() {
  const { view } = useMoney()
  const { h } = view!
  const bills = h.categories.filter((c) => c.bucket === 'fixed' && c.id)
  const hasSupport = h.income.some((i) => i.isSupport)
  const [income, setIncome] = useState('')
  const [supportStops, setSupportStops] = useState(false)
  const [billId, setBillId] = useState('')
  const [billAmount, setBillAmount] = useState('')
  const [newCost, setNewCost] = useState('')
  const [oneOff, setOneOff] = useState('')

  const changes: WhatIfChanges = {
    ownIncome: income.trim() ? parseAmount(income) : null,
    supportStops,
    billChange: billId && billAmount.trim() ? { categoryId: billId, amount: parseAmount(billAmount) } : null,
    newMonthlyCost: newCost.trim() ? parseAmount(newCost) : null,
    oneOff: oneOff.trim() ? parseAmount(oneOff) : null,
  }
  const any = changes.ownIncome != null || supportStops || !!changes.billChange || !!changes.newMonthlyCost || !!changes.oneOff
  const r = whatIf(h, changes)
  const short = shortfallWarning(r.after.plan)
  const reset = () => {
    setIncome('')
    setSupportStops(false)
    setBillId('')
    setBillAmount('')
    setNewCost('')
    setOneOff('')
  }
  const ownNow = h.income.filter((i) => !i.isSupport).reduce((t, i) => t + i.amount, 0)
  const efText = (e: typeof r.before.emergency) => (e.reached ? 'Reached' : e.monthsToTarget === null ? 'No monthly amount' : duration(e.monthsToTarget))

  return (
    <Card data-testid="what-if">
      <h2>What if…</h2>
      <Muted className="mt-1.5">Try a change and see what it does to your month. Nothing is saved.</Muted>
      <div className="mt-3 grid gap-x-4 sm:grid-cols-2">
        <Field label="My income becomes (a month)" htmlFor="wi-income" hint={`Now ${fmt(ownNow)}. For example, a new job or fewer hours.`} info={HELP.incomeAmount}>
          <input id="wi-income" className={inputCls} type="number" inputMode="decimal" step="any" placeholder={String(ownNow)} value={income} onChange={(e) => setIncome(e.target.value)} />
        </Field>
        <Field label="A bill changes" htmlFor="wi-bill" hint="For example, keeping the house with a new mortgage, or moving somewhere cheaper.">
          <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-2">
            <select id="wi-bill" className={inputCls} value={billId} onChange={(e) => setBillId(e.target.value)} aria-label="Which bill">
              <option value="">Choose a bill</option>
              {bills.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({fmt(c.monthlyLimit)})
                </option>
              ))}
            </select>
            <input className={inputCls} type="number" inputMode="decimal" step="any" placeholder="Amount" aria-label="New amount for the bill" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} disabled={!billId} />
          </div>
        </Field>
        <Field label="A new monthly cost" htmlFor="wi-new" hint="For example, childcare, a car payment or a lawyer’s payment plan.">
          <input id="wi-new" className={inputCls} type="number" inputMode="decimal" step="any" placeholder="0" value={newCost} onChange={(e) => setNewCost(e.target.value)} />
        </Field>
        <Field label="A one-off amount" htmlFor="wi-oneoff" hint="Money in, like a settlement (use a minus sign for money out, like legal fees). It goes to your savings." info="A single amount, not monthly. It changes your savings and your net position, not your monthly budget.">
          <input id="wi-oneoff" className={inputCls} type="number" inputMode="decimal" step="any" placeholder="0" value={oneOff} onChange={(e) => setOneOff(e.target.value)} />
        </Field>
      </div>
      {hasSupport && (
        <label className="mb-3 flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
          <input type="checkbox" className="size-[20px] accent-sage" checked={supportStops} onChange={(e) => setSupportStops(e.target.checked)} />
          Support payments stop
        </label>
      )}

      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-2 text-[15px]" data-testid="what-if-results">
        <span className="text-soft">Each month</span>
        <b className="text-right text-soft">Now</b>
        <b className="text-right text-soft">What if</b>
        <Cmp label="Money in" a={r.before.plan.income} b={r.after.plan.income} />
        <Cmp label="Bills and essentials" a={r.before.plan.essentials} b={r.after.plan.essentials} />
        <Cmp label="Saving" a={r.before.plan.savings} b={r.after.plan.savings} />
        <Cmp label="Flexible money" a={r.before.plan.flexibleAllowance} b={r.after.plan.flexibleAllowance} strong />
        <Cmp label="About a week" a={r.before.weekly} b={r.after.weekly} />
        <span className="mt-1 text-soft">Overall</span>
        <span />
        <span />
        <Cmp label="Your net position" a={r.before.net} b={r.after.net} />
        <Text label="Emergency fund" a={efText(r.before.emergency)} b={efText(r.after.emergency)} />
      </div>

      {any && short && (
        <div className="mt-3">
          <Alert tone="over">
            <p>{planShortfallMessage(short, fmt)}</p>
          </Alert>
        </div>
      )}
      {any && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btn('plain', 'sm')} onClick={reset}>
            Start over
          </button>
          <Link
            to="/mona"
            state={{ ask: `I’m thinking through a change: ${describe(changes, bills.find((b) => b.id === billId)?.name)}. My flexible money would go from ${fmt(r.before.plan.flexibleAllowance)} to ${fmt(r.after.plan.flexibleAllowance)} a month. Can you help me think it through?` }}
            className={btn('ghost', 'sm')}
          >
            Talk it through with Mona
          </Link>
        </div>
      )}
    </Card>
  )
}

function describe(c: WhatIfChanges, billName?: string): string {
  const parts: string[] = []
  if (c.ownIncome != null) parts.push(`my income becomes ${fmt(c.ownIncome)} a month`)
  if (c.supportStops) parts.push('support payments stop')
  if (c.billChange) parts.push(`${billName ?? 'a bill'} becomes ${fmt(c.billChange.amount)}`)
  if (c.newMonthlyCost) parts.push(`a new cost of ${fmt(c.newMonthlyCost)} a month`)
  if (c.oneOff) parts.push(`a one-off ${c.oneOff > 0 ? 'amount in' : 'cost'} of ${fmt(Math.abs(c.oneOff))}`)
  return parts.join(', ')
}

function Cmp({ label, a, b, strong }: { label: string; a: number; b: number; strong?: boolean }) {
  const changed = Math.round(a * 100) !== Math.round(b * 100)
  return (
    <Line label={label} strong={strong}>
      <span className="text-right tabular-nums">{fmt(a)}</span>
      <span className={`text-right tabular-nums ${changed ? (b < a ? 'text-rose' : 'text-sage') : ''} ${strong ? 'font-semibold' : ''}`}>{fmt(b)}</span>
    </Line>
  )
}

function Text({ label, a, b }: { label: string; a: string; b: string }) {
  return (
    <Line label={label}>
      <span className="text-right">{a}</span>
      <span className="text-right">{b}</span>
    </Line>
  )
}

function Line({ label, strong, children }: { label: string; strong?: boolean; children: ReactNode }) {
  return (
    <>
      <span className={strong ? 'font-semibold' : ''}>{label}</span>
      {children}
    </>
  )
}
