import { createFileRoute } from '@tanstack/react-router'
import { Card, Head } from '~/components/ui'

export const Route = createFileRoute('/_app/profile')({
  head: () => ({ meta: [{ title: 'Profile · Mona' }] }),
  component: ProfilePage,
})

function ProfilePage() {
  return (
    <>
      <Head title="Profile" />
      <Card>
        <p className="text-soft">Your details, exports and Delete my data. Coming soon.</p>
      </Card>
    </>
  )
}
