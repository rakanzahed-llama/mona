import { Link, createFileRoute } from '@tanstack/react-router'
import { useChecklist } from '~/components/useChecklist'
import { Alert, Bar, Card, Head, Row, Stack, btn } from '~/components/ui'
import { CREDIT_KEYS } from '~/lib/credit'
import { CHECKLIST, CHECKLIST_KEYS, checklistTip } from '~/lib/content'
import { useHousehold } from '~/lib/household'

export const Route = createFileRoute('/_app/checklist')({
  head: () => ({ meta: [{ title: 'Action checklist · Mona' }] }),
  component: Checklist,
})

function Checklist() {
  const { done, loaded, error, toggle } = useChecklist()
  const involvement = useHousehold().data?.profile.involvement ?? null
  const total = CHECKLIST_KEYS.size
  const n = [...done].filter((k) => CHECKLIST_KEYS.has(k)).length
  const tip = checklistTip(involvement)
  const creditDone = [...done].filter((k) => CREDIT_KEYS.has(k)).length

  return (
    <>
      <Head title="Action checklist" sub={loaded ? `${n} of ${total} done. One step at a time is enough.` : 'One step at a time is enough.'} />
      <Stack>
        {tip && (
          <Alert tone="info">
            <p>{tip}</p>
          </Alert>
        )}
        {error && (
          <Alert>
            <p>We couldn’t load your progress. Please refresh.</p>
          </Alert>
        )}
        <Card aria-hidden="true">
          <Bar spent={n} limit={total} height={12} />
        </Card>
        {CHECKLIST.map((p) => {
          const d = p.tasks.filter((t) => done.has(t.key)).length
          return (
            <Card key={p.key}>
              <Row>
                <h2>{p.title}</h2>
                <span className="text-sm text-soft">
                  {d}/{p.tasks.length}
                </span>
              </Row>
              <p className="mt-1 mb-2 text-sm text-soft">{p.sub}</p>
              {p.tasks.map((t) => {
                const on = done.has(t.key)
                return (
                  <label key={t.key} className="flex cursor-pointer items-start gap-3 border-t border-line py-3 first-of-type:border-t-0">
                    <input type="checkbox" className="mt-0.5 size-[22px] flex-none accent-sage" checked={on} disabled={!loaded} onChange={(e) => toggle(t.key, e.target.checked)} />
                    <span className={on ? 'text-soft line-through' : ''}>{t.text}</span>
                  </label>
                )
              })}
            </Card>
          )
        })}
        <Card data-testid="credit-card">
          <Row>
            <h2>Check your credit report</h2>
            <span className="text-sm text-soft">
              {creditDone}/{CREDIT_KEYS.size}
            </span>
          </Row>
          <p className="mt-1 text-sm text-soft">A guided look at what’s in your name: accounts you may not know about, joint debts still open, and late payments that aren’t yours. Worth doing every few months.</p>
          <Link to="/credit" className={btn(creditDone ? 'ghost' : 'solid', 'sm', 'mt-3')}>
            {creditDone === 0 ? 'Start the check' : creditDone === CREDIT_KEYS.size ? 'Look at it again' : 'Carry on'}
          </Link>
        </Card>
      </Stack>
    </>
  )
}
