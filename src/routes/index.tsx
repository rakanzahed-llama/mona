import { Link, createFileRoute } from '@tanstack/react-router'

// Placeholder only. The landing page is built in Phase 3.
export const Route = createFileRoute('/')({ component: Placeholder })

function Placeholder() {
  return (
    <main className="mx-auto grid min-h-screen max-w-xl content-center gap-3 p-6">
      <h1 className="font-heading text-4xl text-sage">Mona</h1>
      <p className="text-soft">The landing page arrives in Phase 3.</p>
      <p className="flex gap-4">
        <Link to="/signup">Create account</Link>
        <Link to="/login">Sign in</Link>
      </p>
    </main>
  )
}
