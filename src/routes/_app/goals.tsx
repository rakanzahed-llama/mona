import { createFileRoute } from '@tanstack/react-router'
import { useSheets, type FormValues } from '~/components/Sheets'
import { PageLoading, useMoney } from '~/components/useMoney'
import { Bar, Big, Card, Disclaimer, Head, Muted, Pill, Row, Stack, btn } from '~/components/ui'
import { goalProgress, roundMoney } from '~/lib/finance'
import { formatMoney as fmt } from '~/lib/format'
import { HELP } from '~/lib/field-help'
import { duration } from '~/lib/dates'
import { useChange, type Row as DbRow } from '~/lib/household'

export const Route = createFileRoute('/_app/goals')({
  head: () => ({ meta: [{ title: 'Goals · Mona' }] }),
  component: Goals,
})

type Goal = DbRow<'savings_goals'>
const money = (v: unknown) => Math.max(0, roundMoney(Number(v) || 0))

function Goals() {
  const { view, error } = useMoney()
  const { openForm } = useSheets()
  const { change } = useChange()
  if (!view) return <PageLoading error={error} />
  const { data, h, spending, ef } = view
  const efGoal = data.goals.find((g) => g.is_emergency_fund)
  const others = data.goals.filter((g) => !g.is_emergency_fund)

  function editEmergency() {
    openForm({
      title: 'Emergency fund',
      sub: `It counts savings accounts marked Mine, so update their balances on My financial life.`,
      fields: [
        {
          key: 'target',
          label: 'Your target',
          type: 'number',
          value: ef.customTarget ? ef.target : '',
          placeholder: fmt(ef.automaticTarget),
          info: HELP.efTarget,
          hint: `Leave blank to use 3 months of essentials (${fmt(ef.automaticTarget)}), which updates when your essentials change.`,
        },
        { key: 'monthly', label: 'How much to put in each month', type: 'number', value: efGoal?.monthly_contribution ?? 0, hint: 'A monthly amount, not the total.', info: HELP.efMonthly },
      ],
      onSave: (v) => {
        const monthly = money(v.monthly)
        // 0 or blank means "use the automatic target".
        const target = money(v.target) > 0 ? money(v.target) : null
        const patch = { monthly_contribution: monthly, target_amount: target }
        if (efGoal) change([{ kind: 'update', list: 'goals', id: efGoal.id, patch }], { message: 'Saved' })
        else change([{ kind: 'insert', list: 'goals', row: { id: crypto.randomUUID(), title: 'Emergency fund', is_emergency_fund: true, ...patch } }], { message: 'Saved' })
      },
    })
  }

  function editGoal(g: Goal | null) {
    openForm({
      title: g ? 'Edit goal' : 'Add a goal',
      fields: [
        { key: 'title', label: 'What are you saving for?', value: g?.title, placeholder: 'e.g. Kids summer camp' },
        { key: 'target', label: 'Total you want to reach', type: 'number', value: g?.target_amount, info: HELP.goalTarget },
        { key: 'current', label: 'Saved so far', type: 'number', value: g?.current_amount ?? 0, info: HELP.goalCurrent },
        { key: 'monthly', label: 'Save each month', type: 'number', value: g?.monthly_contribution, info: HELP.goalMonthly },
      ],
      onSave: (v: FormValues) => {
        const title = String(v.title).slice(0, 60)
        if (!title) return 'Add a name for this goal.'
        if (!(Number(v.target) > 0)) return 'Enter the total you want to reach.'
        const patch = { title, target_amount: money(v.target), current_amount: money(v.current), monthly_contribution: money(v.monthly) }
        if (g) change([{ kind: 'update', list: 'goals', id: g.id, patch }], { message: 'Saved' })
        else change([{ kind: 'insert', list: 'goals', row: { id: crypto.randomUUID(), is_emergency_fund: false, ...patch } }], { message: 'Goal added' })
      },
      onDelete: g ? () => void change([{ kind: 'delete', list: 'goals', id: g.id }], { message: 'Goal deleted' }) : undefined,
      deleteLabel: 'Delete goal',
    })
  }

  const pct = Math.round(ef.progress * 100)
  return (
    <>
      <Head
        title="Goals"
        sub={`${fmt(spending.plan.savings)} a month goes to savings before flexible spending.`}
        action={
          <button type="button" className={btn()} onClick={() => editGoal(null)}>
            Add a goal
          </button>
        }
      />
      <Stack>
        <Card>
          <Row>
            <h2>Emergency fund</h2>
            <div className="flex items-center gap-2">
              <Pill tone={ef.reached ? 'ok' : 'warn'}>{pct}%</Pill>
              <button type="button" className={btn('ghost', 'sm')} onClick={editEmergency}>
                Edit
              </button>
            </div>
          </Row>
          <Big small={`of ${fmt(ef.target)}`}>{fmt(ef.current)}</Big>
          <Bar spent={ef.current} limit={ef.target} height={14} />
          <Muted>
            You put in {fmt(ef.monthly)} a month.{' '}
            {ef.customTarget
              ? `You set this target yourself. The usual guide is 3 months of essentials (${fmt(ef.automaticTarget)}).`
              : `The target is 3 months of essentials (3 × ${fmt(spending.plan.essentials)}) and updates when your essentials change.`}{' '}
            It counts your own savings accounts.{' '}
            {ef.monthsToTarget === 0 ? (
              'You have reached it.'
            ) : ef.monthsToTarget === null ? (
              'Set a monthly amount to see when you will get there.'
            ) : (
              <>
                You’ll get there in about <b className="text-ink">{duration(ef.monthsToTarget)}</b>.
              </>
            )}
          </Muted>
        </Card>

        {others.map((g) => {
          const gp = goalProgress(h.goals.find((x) => x.id === g.id)!)
          return (
            <Card key={g.id}>
              <Row>
                <h2>{g.title}</h2>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-soft">{fmt(g.monthly_contribution)}/month</span>
                  <button type="button" className={btn('ghost', 'sm')} onClick={() => editGoal(g)}>
                    Edit
                  </button>
                </div>
              </Row>
              <div className="mt-2 text-2xl font-semibold">
                {fmt(gp.current)} <span className="text-sm font-normal text-soft">of {fmt(gp.target)}</span>
              </div>
              <Bar spent={gp.current} limit={gp.target} />
              <Muted>{gp.reached ? 'Reached. Well done.' : gp.monthsToTarget ? `About ${duration(gp.monthsToTarget)} to go.` : 'Set a monthly amount to see when you’ll get there.'}</Muted>
            </Card>
          )
        })}

        <Card className="text-center">
          <p className="mb-3 text-sm text-soft">Saving for something else? A holiday, a deposit, a new car.</p>
          <button type="button" className={btn('ghost')} onClick={() => editGoal(null)}>
            Add a goal
          </button>
        </Card>
      </Stack>
      <Disclaimer />
    </>
  )
}
