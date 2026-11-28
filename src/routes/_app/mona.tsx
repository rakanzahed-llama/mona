import { createFileRoute } from '@tanstack/react-router'
import { Card, Head } from '~/components/ui'

export const Route = createFileRoute('/_app/mona')({
  head: () => ({ meta: [{ title: 'Ask Mona · Mona' }] }),
  component: MonaPage,
})

function MonaPage() {
  return (
    <>
      <Head title="Ask Mona" />
      <Card>
        <p className="text-soft">Chat with Mona about your money. This arrives in the next part of the build.</p>
      </Card>
    </>
  )
}
