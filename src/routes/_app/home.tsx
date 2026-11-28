import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getBrowserSupabase } from '~/lib/supabase/client'

// Placeholder: the real Home page is built in Phase 3.
export const Route = createFileRoute('/_app/home')({
  head: () => ({ meta: [{ title: 'Home · Mona' }] }),
  component: Home,
})

function Home() {
  const { user } = Route.useRouteContext()
  const profile = useQuery({
    queryKey: ['profile', user.id],
    queryFn: async () => {
      const { data, error } = await getBrowserSupabase().from('profiles').select('first_name').eq('user_id', user.id).single()
      if (error) throw error
      return data
    },
  })
  const name = profile.data?.first_name
  return (
    <>
      <h1>{name ? `Good to see you, ${name}` : 'Good to see you'}</h1>
      <p className="mt-2 text-soft">You’re signed in. Your home page arrives in Phase 3.</p>
    </>
  )
}
