import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { getSessionUser } from '~/lib/auth.functions'
import { signOut } from '~/lib/sign-out'

/** Everything inside the signed-in app. The user is checked on the server before each page. */
export const Route = createFileRoute('/_app')({
  beforeLoad: async () => {
    const user = await getSessionUser()
    if (!user) throw redirect({ to: '/login', replace: true })
    return { user }
  },
  component: AppLayout,
})

function AppLayout() {
  const queryClient = useQueryClient()
  return (
    <div className="mx-auto max-w-[1100px] px-4 pt-16 pb-28 sm:px-11">
      <Outlet />
      <button
        type="button"
        onClick={() => void signOut(queryClient)}
        className="mt-10 min-h-9 font-semibold text-sage underline underline-offset-3"
      >
        Sign out
      </button>
    </div>
  )
}
