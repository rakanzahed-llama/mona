import { createFileRoute, redirect } from '@tanstack/react-router'
import { AuthForm, AuthShell } from '~/components/AuthForm'
import { getSessionUser } from '~/lib/auth.functions'

export const Route = createFileRoute('/login')({
  beforeLoad: async () => {
    if (await getSessionUser()) throw redirect({ to: '/home' })
  },
  head: () => ({ meta: [{ title: 'Sign in · Mona' }] }),
  component: () => (
    <AuthShell title="Welcome back" sub="Sign in to see where things stand.">
      <AuthForm mode="login" />
    </AuthShell>
  ),
})
