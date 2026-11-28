import { createFileRoute, redirect } from '@tanstack/react-router'
import { AuthForm, AuthShell } from '~/components/AuthForm'
import { getSessionUser } from '~/lib/auth.functions'

export const Route = createFileRoute('/signup')({
  beforeLoad: async () => {
    if (await getSessionUser()) throw redirect({ to: '/home' })
  },
  head: () => ({ meta: [{ title: 'Create account · Mona' }] }),
  component: () => (
    <AuthShell title="Create your account" sub="Your information stays private to you.">
      <AuthForm mode="signup" />
    </AuthShell>
  ),
})
