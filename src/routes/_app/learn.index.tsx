import { Link, createFileRoute } from '@tanstack/react-router'
import { Card, Head, Stack } from '~/components/ui'
import { GLOSSARY } from '~/lib/glossary'
import { ALL_LESSONS, LESSON_GROUPS, readingMinutes } from '~/lib/lessons'

export const Route = createFileRoute('/_app/learn/')({
  head: () => ({ meta: [{ title: 'Learn · Mona' }] }),
  component: Learn,
})

function Learn() {
  return (
    <>
      <Head title="Learn" sub={`${ALL_LESSONS.length} short lessons in plain language. General information, not legal or financial advice.`} />
      <Stack>
        <Card className="border-sage">
          <Link to="/learn/glossary" className="flex min-h-11 items-center justify-between gap-3 text-ink no-underline">
            <span>
              <span className="block font-heading text-[22px]">Money words, explained</span>
              <span className="mt-0.5 block text-sm text-soft">Liability, equity, compound interest, APR and {GLOSSARY.length - 4} more, in plain language with small examples.</span>
            </span>
            <span className="flex-none font-semibold text-sage" aria-hidden="true">
              →
            </span>
          </Link>
        </Card>
        {LESSON_GROUPS.map((g) => (
          <Card key={g.group}>
            <h2 className="mb-1.5">{g.group}</h2>
            <ul className="m-0 list-none p-0">
              {g.lessons.map((l) => (
                <li key={l.slug} className="border-t border-line first:border-t-0">
                  <Link to="/learn/$slug" params={{ slug: l.slug }} className="flex min-h-11 items-start justify-between gap-3 py-3 text-ink no-underline">
                    <span>
                      <span className="block font-semibold">{l.title}</span>
                      <span className="mt-0.5 block text-sm text-soft">{l.summary}</span>
                    </span>
                    <span className="flex-none text-sm font-medium whitespace-nowrap text-soft">{readingMinutes(l.article)} min</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </Stack>
    </>
  )
}
