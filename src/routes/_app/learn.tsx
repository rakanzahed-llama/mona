import { createFileRoute } from '@tanstack/react-router'
import { Card, Head } from '~/components/ui'

export const Route = createFileRoute('/_app/learn')({
  head: () => ({ meta: [{ title: 'Learn · Mona' }] }),
  component: LearnPage,
})

function LearnPage() {
  return (
    <>
      <Head title="Learn" />
      <Card>
        <p className="text-soft">Short, plain-language lessons. Coming soon.</p>
      </Card>
    </>
  )
}
