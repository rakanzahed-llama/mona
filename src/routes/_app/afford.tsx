import { useState, type ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { AddSpendingButton, useSheets } from '~/components/Sheets'
import { PageLoading, useMoney } from '~/components/useMoney'
import { Card, Disclaimer, Field, Grid, Head, Label, Muted, btn, inputCls, parseAmount } from '~/components/ui'
import { affordCheck, type AffordResult } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'

export const Route = createFileRoute('/_app/afford')({
  head: () => ({ meta: [{ title: 'Can I afford it? · Mona' }] }),
  component: Afford,
})

const CHIPS = [25, 60, 150, 400]

/** Plain-words verdict for an afford check. Copy from the prototype; numbers from finance.ts. */
function verdictText(r: AffordResult, name: string, limit: number, variable: boolean): { tone: 'ok' | 'warn' | 'over'; title: string; body: string } {
  switch (r.verdict) {
    case 'enter_amount':
      return { tone: 'ok', title: 'Enter an amount', body: 'Type what you are thinking of spending.' }
    case 'dips_into_savings': {
      const d = r.emergencyDelayWeeks
      return {
        tone: 'over',
        title: 'This would dip into savings',
        body: `Your flexible money only covers ${fmt(Math.max(r.month.before, 0))} of it. The other ${fmt(r.fromSavings)} would come from savings${d ? `, which pushes your emergency fund back about ${d} week${d > 1 ? 's' : ''}` : ''}.`,
      }
    }
    case 'over_week':
      return {
        tone: 'warn',
        title: 'You can, but it’s more than this week’s share',
        body: `It fits this month, leaving ${fmt(r.month.after)} for the remaining ${r.daysLeftInMonth} day${r.daysLeftInMonth === 1 ? '' : 's'}. Next week’s flexible spending would need to be lighter.`,
      }
    case 'over_category':
      return {
        tone: 'warn',
        title: 'It fits, but goes past your plan',
        body: `${name} would be ${fmt(-r.category.after)} over its ${fmt(limit)} limit${variable ? ', so the extra comes out of flexible money' : ''}. Your flexible money still covers it.`,
      }
    case 'fits':
      return { tone: 'ok', title: 'Yes, this fits comfortably', body: `You’d still have ${fmt(r.week.after)} left this week and ${fmt(r.month.after)} for the month.` }
  }
}

function Afford() {
  const { view, error } = useMoney()
  const { openAddSpending } = useSheets()
  const [amountText, setAmountText] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  if (!view) return <PageLoading error={error} />
  const { data, h, today, spending } = view

  const options = data.categories.filter((c) => c.bucket !== 'fixed')
  const head = <Head title="Can I afford this?" sub="See the effect before you spend." action={<AddSpendingButton />} />
  if (!options.length)
    return (
      <>
        {head}
        <Card>
          <p className="text-soft">Add a spending category on the Budget page first.</p>
        </Card>
      </>
    )

  const cat = options.find((c) => c.id === picked) ?? options.find((c) => c.bucket === 'flexible') ?? options[0]!
  const amount = parseAmount(amountText)
  const r = affordCheck(h, today, amount, cat.id)
  const v = verdictText(r, cat.name, cat.monthly_limit, cat.bucket === 'variable')
  const used = Math.min(Math.max(r.month.before, 0), r.flexibleHit)
  const rows: [string, number, number][] = [
    ['This week’s flexible', r.week.before, r.week.after],
    ['Flexible for the month', r.month.before, r.month.after],
    [`${cat.name} left`, r.category.before, r.category.after],
  ]
  const toneBg = { ok: 'bg-sage-bg', warn: 'bg-amber-bg', over: 'bg-rose-bg' }[v.tone]

  return (
    <>
      {head}
      <Grid>
        <Card>
          <Field label="How much?" htmlFor="affAmt">
            <input id="affAmt" className={inputCls} type="number" inputMode="decimal" min={0} step={1} placeholder="0" value={amountText} onChange={(e) => setAmountText(e.target.value)} />
          </Field>
          <div className="-mt-1 mb-4 flex flex-wrap gap-2">
            {CHIPS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={amount === n}
                onClick={() => setAmountText(String(n))}
                className={`min-h-10 rounded-full border px-3.5 py-2 text-sm ${amount === n ? 'border-sage bg-sage-bg font-semibold text-sage' : 'border-line bg-card'}`}
              >
                {fmt(n)}
              </button>
            ))}
          </div>
          <Field label="What’s it for?" htmlFor="affCat">
            <select id="affCat" className={inputCls} value={cat.id} onChange={(e) => setPicked(e.target.value)}>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.bucket})
                </option>
              ))}
            </select>
          </Field>
          <Muted>Groceries and transport come from essentials first. Anything past their limit comes out of flexible money.</Muted>
        </Card>

        <Card aria-live="polite">
          <div className={`mt-1 mb-4 rounded-[14px] px-[18px] py-4 ${toneBg}`}>
            <h2 className="mb-1.5 text-2xl">{v.title}</h2>
            <p>{v.body}</p>
          </div>
          <Label>Flexible money left this month</Label>
          <div className="mt-2 mb-3.5 flex h-4 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <div className="bg-sage" style={{ flex: Math.max(0, r.month.before - used) }} />
            <div className={r.verdict === 'dips_into_savings' ? 'bg-rose' : 'bg-amber'} style={{ flex: used }} />
            <div style={{ flex: Math.max(0, spending.flexibleSpent) }} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2.5 text-[15px]">
            <span className="text-soft">Effect</span>
            <b className="text-right text-soft">Before → after</b>
            {rows.map(([label, before, after]) => (
              <Row2 key={label} label={label}>
                {fmt(before)} → <span className={after < 0 ? 'text-rose' : ''}>{fmt(after)}</span>
              </Row2>
            ))}
            <Row2 label="Emergency fund">{r.emergencyDelayWeeks === null ? 'Uses savings' : r.emergencyDelayWeeks > 0 ? `~${r.emergencyDelayWeeks} wk later` : 'No change'}</Row2>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={btn('solid', 'sm')} disabled={!(amount > 0)} onClick={() => openAddSpending({ amount, categoryId: cat.id })}>
              Log it as spent
            </button>
            {amount > 0 && (
              <Link to="/mona" state={{ ask: `I’m thinking of spending ${fmt(amount)} on ${cat.name.toLowerCase()}. Is that wise right now?` }} className={btn('ghost', 'sm')}>
                Ask Mona
              </Link>
            )}
          </div>
        </Card>
      </Grid>
      <Disclaimer />
    </>
  )
}

function Row2({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span>{label}</span>
      <b className="text-right whitespace-nowrap">{children}</b>
    </>
  )
}
