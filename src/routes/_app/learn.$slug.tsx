import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { renderMarkdown } from '~/components/Markdown'
import { Card, Disclaimer, btn } from '~/components/ui'
import { findLesson, readingMinutes } from '~/lib/lessons'

export const Route = createFileRoute('/_app/learn/$slug')({
  loader: ({ params }) => {
    const found = findLesson(params.slug)
    if (!found) throw notFound()
    return found
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.lesson.title ?? 'Learn'} · Mona` }] }),
  component: LessonPage,
  notFoundComponent: () => (
    <Card>
      <p className="text-soft">That lesson wasn’t found.</p>
      <Link to="/learn" className={btn('ghost', 'sm', 'mt-3')}>
        All lessons
      </Link>
    </Card>
  ),
})

function LessonPage() {
  const { lesson, group, next } = Route.useLoaderData()
  return (
    <article className="max-w-[68ch]">
      <Link to="/learn" className="text-sm font-semibold text-sage">
        ← All lessons
      </Link>
      <p className="mt-5 text-sm text-soft">
        {group} · {readingMinutes(lesson.article)} min read
      </p>
      <h1 className="mt-1 mb-5">{lesson.title}</h1>
      <div className="text-[17px] leading-[1.65] [&_li]:mt-1.5 [&_p+p]:mt-4 [&_p+ul]:mt-3 [&_ul+p]:mt-4">{renderMarkdown(lesson.article)}</div>
      {next && (
        <Card className="mt-8">
          <p className="text-sm text-soft">Next</p>
          <Link to="/learn/$slug" params={{ slug: next.slug }} className="mt-1 block font-semibold text-sage">
            {next.title} →
          </Link>
        </Card>
      )}
      <Disclaimer />
    </article>
  )
}
