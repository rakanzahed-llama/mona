import { createFileRoute } from '@tanstack/react-router'
import { Card, Head } from '~/components/ui'

export const Route = createFileRoute('/_app/bank')({
  head: () => ({ meta: [{ title: 'Bank & imports · Mona' }] }),
  component: BankPage,
})

function BankPage() {
  return (
    <>
      <Head title="Bank &amp; imports" />
      <Card>
        <p className="text-soft">Upload a bank statement and choose what counts. This arrives in the next part of the build.</p>
      </Card>
    </>
  )
}
