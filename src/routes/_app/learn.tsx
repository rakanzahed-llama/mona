import { createFileRoute } from '@tanstack/react-router'
import { Card, Head, Stack } from '~/components/ui'
import { LESSONS } from '~/lib/content'

export const Route = createFileRoute('/_app/learn')({
  head: () => ({ meta: [{ title: 'Learn · Mona' }] }),
  component: Learn,
})

function Learn() {
  const count = LESSONS.reduce((t, g) => t + g.lessons.length, 0)
  return (
    <>
      <Head title="Learn" sub={`${count} short lessons in plain language. General information, not legal or financial advice.`} />
      <Stack>
        {LESSONS.map((g) => (
          <Card key={g.group}>
            <h2 className="mb-1.5">{g.group}</h2>
            {g.lessons.map((l) => (
              <details key={l.title} className="group border-t border-line py-1 first-of-type:border-t-0">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                  <span>{l.title}</span>
                  <span className="text-sm font-medium whitespace-nowrap text-soft">{l.minutes} min</span>
                </summary>
                <p className="max-w-[64ch] pb-3.5 text-soft">{l.body}</p>
              </details>
            ))}
          </Card>
        ))}
      </Stack>
    </>
  )
}
