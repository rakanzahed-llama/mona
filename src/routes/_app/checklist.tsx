import { createFileRoute } from '@tanstack/react-router'
import { Card, Head } from '~/components/ui'

export const Route = createFileRoute('/_app/checklist')({
  head: () => ({ meta: [{ title: 'Action checklist · Mona' }] }),
  component: ChecklistPage,
})

function ChecklistPage() {
  return (
    <>
      <Head title="Action checklist" />
      <Card>
        <p className="text-soft">Steps to understand, untangle, steady and protect your money. Coming soon.</p>
      </Card>
    </>
  )
}
