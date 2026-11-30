import { Link, createFileRoute } from '@tanstack/react-router'
import { useChecklist } from '~/components/useChecklist'
import { Alert, Bar, Card, Disclaimer, Head, Row, Stack, btn } from '~/components/ui'
import { CREDIT_GROUPS, CREDIT_KEYS } from '~/lib/credit'

export const Route = createFileRoute('/_app/credit')({
  head: () => ({ meta: [{ title: 'Credit report check · Mona' }] }),
  component: Credit,
})

function Credit() {
  const { done, loaded, error, toggle } = useChecklist()
  const total = CREDIT_KEYS.size
  const n = [...done].filter((k) => CREDIT_KEYS.has(k)).length

  return (
    <>
      <Link to="/checklist" className="mb-2 inline-block text-sm text-soft">
        ← Action checklist
      </Link>
      <Head title="Credit report check" sub={loaded ? `${n} of ${total} done. Your credit report shows what’s in your name, including things you may not know about.` : 'Your credit report shows what’s in your name, including things you may not know about.'} />
      <Stack>
        {error && (
          <Alert>
            <p>We couldn’t load your progress. Please refresh.</p>
          </Alert>
        )}
        <Card aria-hidden="true">
          <Bar spent={n} limit={total} height={12} />
        </Card>
        {CREDIT_GROUPS.map((g) => (
          <Card key={g.title}>
            <Row>
              <h2>{g.title}</h2>
              <span className="text-sm text-soft">
                {g.steps.filter((s) => done.has(s.key)).length}/{g.steps.length}
              </span>
            </Row>
            <p className="mt-1 mb-2 text-sm text-soft">{g.sub}</p>
            {g.steps.map((s) => {
              const on = done.has(s.key)
              return (
                <label key={s.key} className="flex cursor-pointer items-start gap-3 border-t border-line py-3 first-of-type:border-t-0">
                  <input type="checkbox" className="mt-0.5 size-[22px] flex-none accent-sage" checked={on} disabled={!loaded} onChange={(e) => toggle(s.key, e.target.checked)} aria-label={s.title} />
                  <span>
                    <span className={`block font-semibold ${on ? 'text-soft line-through' : ''}`}>{s.title}</span>
                    <span className="mt-0.5 block text-sm text-soft">{s.detail}</span>
                  </span>
                </label>
              )
            })}
          </Card>
        ))}
        <Alert tone="info" actions={<Link to="/money" className={btn('ghost', 'sm')}>My financial life</Link>}>
          <p>Found an account you didn’t know about? Add it to My financial life and mark whose it is, so your numbers stay right.</p>
        </Alert>
        <p className="text-sm text-soft">
          If you think someone is using your details without permission, or controlling your money, you’re not alone. A domestic abuse helpline or legal aid service can help you plan next steps safely.
        </p>
      </Stack>
      <Disclaimer />
    </>
  )
}
