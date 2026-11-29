import { Link, createFileRoute } from '@tanstack/react-router'
import { AddSpendingButton, useSheets } from '~/components/Sheets'
import { PageLoading, useMoney } from '~/components/useMoney'
import { Alert, Amt, Big, Card, Grid, Head, Label, List, Muted, OwnerPill, Row, Stack, Bar, btn, linkBtn } from '~/components/ui'
import { daysLeftInMonth, planShortfallMessage, shortfallWarning, supportState, supportStatusFor, upcoming } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { inDays, longDate, monthName, ordinal, shortDate } from '~/lib/dates'
import { useChange } from '~/lib/household'

export const Route = createFileRoute('/_app/home')({
  head: () => ({ meta: [{ title: 'Home · Mona' }] }),
  component: Home,
})

function Home() {
  const { view, error } = useMoney()
  const { openAddSpending } = useSheets()
  const { change } = useChange()
  if (!view) return <PageLoading error={error} />
  const { data, h, today, spending: s, position: pos } = view
  const p = s.plan
  const left = daysLeftInMonth(today)
  const name = data.profile.first_name
  const groceries = data.categories.find((c) => c.bucket === 'variable' && c.name === 'Groceries')
  const groc = groceries && s.categories.find((c) => c.categoryId === groceries.id)
  const shortfall = shortfallWarning(p)
  const catName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? 'Spending'

  const support = data.income.filter((i) => i.is_support)
  const bills = upcoming(h, today, 30)

  return (
    <>
      <Head
        title={name ? `Good to see you, ${name}` : 'Good to see you'}
        sub={`${longDate(today)} · ${left} day${left === 1 ? '' : 's'} left in ${monthName(today)}`}
        action={<AddSpendingButton />}
      />
      <Stack>
        {shortfall && (
          <Alert
            tone="over"
            actions={
              <Link to="/budget" className={btn('solid', 'sm')}>
                Review budget
              </Link>
            }
          >
            <ShortfallText text={planShortfallMessage(shortfall, fmt)} />
          </Alert>
        )}

        {support.map((i) => {
          const receipt = data.receipts.find((r) => r.income_source_id === i.id && r.month === data.month && r.status !== 'missed')
          const state = supportState(i.pay_day, today, !!receipt)
          if (state === 'received')
            return receipt?.status === 'partial' ? (
              <Alert key={i.id}>
                <p>
                  <b>{i.name}: part of it arrived.</b> {fmt(receipt.amount ?? 0)} of {fmt(receipt.expected_amount ?? i.amount)} this month. It’s in your support record on My financial life.
                </p>
              </Alert>
            ) : (
              <Alert key={i.id} tone="ok">
                <p>
                  <b>{i.name} received.</b> {fmt(receipt?.amount ?? i.amount)} arrived this month.
                </p>
              </Alert>
            )
          if (state === 'expected')
            return (
              <Alert key={i.id} tone="ok">
                <p>
                  <b>
                    {i.name} expected {inDays(i.pay_day - Number(today.slice(8))).toLowerCase()}.
                  </b>{' '}
                  {fmt(i.amount)} due on the {ordinal(i.pay_day)}.
                </p>
              </Alert>
            )
          return (
            <Alert
              key={i.id}
              actions={
                <button
                  type="button"
                  className={btn('solid', 'sm')}
                  onClick={() =>
                    change([{ kind: 'insert', list: 'receipts', row: { id: crypto.randomUUID(), income_source_id: i.id, month: data.month, received_on: today, amount: i.amount, expected_amount: i.amount, status: supportStatusFor(i.amount, i.amount, today, `${data.month.slice(0, 8)}${String(i.pay_day).padStart(2, '0')}`) } }], {
                      message: 'Marked as received',
                    })
                  }
                >
                  Mark received
                </button>
              }
              more={
                <Link to="/mona" state={{ ask: 'My support payment hasn’t arrived this month. What should I do?' }} className={btn('ghost', 'sm')}>
                  What can I do?
                </Link>
              }
            >
              <p>
                <b>{i.name} not received yet.</b> {fmt(i.amount)} was due on the {ordinal(i.pay_day)}. Your plan counts on it, so if it doesn’t arrive you’d be {fmt(i.amount)} short this month.
              </p>
            </Alert>
          )
        })}

        {data.reviewCount > 0 && (
          <Alert
            tone="info"
            actions={
              <Link to="/bank" className={btn('solid', 'sm')}>
                Review
              </Link>
            }
          >
            <p>
              <b>
                {data.reviewCount} bank transaction{data.reviewCount > 1 ? 's' : ''} to review.
              </b>{' '}
              Nothing counts until you include it.
            </p>
          </Alert>
        )}

        <Grid>
          <Card>
            <Label>Left to spend this month</Label>
            <Big>{fmt(s.leftThisMonth)}</Big>
            <Bar spent={s.flexibleSpent} limit={p.flexibleAllowance} today={today} pace />
            <Muted>
              {fmt(s.flexibleSpent)} spent of {fmt(p.flexibleAllowance)} flexible. Bills, groceries, transport and savings are already set aside.
            </Muted>
          </Card>
          <Card>
            <Label>Weekly flexible budget</Label>
            <Big small="left this week">{fmt(s.leftThisWeek)}</Big>
            <Bar spent={s.weekSpent} limit={s.weekly} />
            <Muted>
              {fmt(s.weekly)} a week · {fmt(s.weekSpent)} spent since {shortDate(s.weekStart)}
            </Muted>
          </Card>
        </Grid>

        <Grid>
          {groceries && groc ? (
            <Card>
              <Row>
                <h3>Groceries</h3>
                <span className="text-sm text-soft">
                  {fmt(groc.spent)} of {fmt(groc.limit)}
                </span>
              </Row>
              <Bar spent={groc.spent} limit={groc.limit} today={today} pace />
              <Muted>{groc.overspill > 0 ? `${fmt(groc.overspill)} over plan; the extra comes out of flexible money.` : `${fmt(groc.left)} left. The line marks where even spending would be today.`}</Muted>
            </Card>
          ) : null}
          <Card>
            <Row>
              <h3>Your financial position</h3>
              <Link to="/money" className="text-sm text-soft">
                See all
              </Link>
            </Row>
            <div className="mt-2 mb-0.5 text-2xl font-semibold">{fmt(pos.net)}</div>
            <Muted>
              What’s yours: {fmt(pos.assets)} owned minus {fmt(pos.debts)} owed. Joint items are kept separate.
            </Muted>
          </Card>
        </Grid>

        <Grid>
          <Card>
            <h2>Upcoming bills & payments</h2>
            <List>
              {bills.slice(0, 6).map((b) => (
                <li key={`${b.kind}-${b.id}`}>
                  <div>
                    <div>
                      {b.kind === 'incoming' ? `${b.name} (incoming)` : b.name} {b.owner !== 'mine' && <OwnerPill owner={b.owner} />}
                    </div>
                    <div className="text-sm text-soft">
                      {shortDate(b.date)} · {inDays(b.daysAway)}
                    </div>
                  </div>
                  <Amt className={b.kind === 'incoming' ? 'text-sage' : ''}>
                    {b.kind === 'incoming' ? '+' : ''}
                    {fmt(b.amount)}
                  </Amt>
                </li>
              ))}
              {bills.length === 0 && <li className="text-sm text-soft">No bills in the next 30 days. Add them on the Budget page.</li>}
            </List>
          </Card>
          <Card>
            <Row>
              <h2>Recent spending</h2>
              <button type="button" className={linkBtn} onClick={() => openAddSpending()}>
                Add
              </button>
            </Row>
            <List>
              {data.transactions.slice(0, 5).map((t) => (
                <li key={t.id}>
                  <div>
                    <div>{t.note || catName(t.category_id)}</div>
                    <div className="text-sm text-soft">
                      {catName(t.category_id)} · {shortDate(t.spent_on)}
                      {t.source === 'bank' || t.source === 'csv' ? ' · from bank' : ''}
                    </div>
                  </div>
                  <Amt>{fmt(t.amount)}</Amt>
                </li>
              ))}
              {data.transactions.length === 0 && <li className="text-sm text-soft">Nothing logged yet this month. Tap Add spending when you buy something.</li>}
            </List>
          </Card>
        </Grid>
      </Stack>
    </>
  )
}

/** Bolds the first sentence of the plan-short message, as the prototype does. */
function ShortfallText({ text }: { text: string }) {
  const i = text.indexOf('. ')
  return (
    <p>
      <b>{text.slice(0, i + 1)}</b>
      {text.slice(i + 1)}
    </p>
  )
}
