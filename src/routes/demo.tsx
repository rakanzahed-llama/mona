import { Link, createFileRoute } from '@tanstack/react-router'
import { btn } from '~/components/ui'

// Placeholder: demo mode with Sarah's example household arrives in Phase 6.
export const Route = createFileRoute('/demo')({
  head: () => ({ meta: [{ title: 'Example data · Mona' }] }),
  component: Demo,
})

function Demo() {
  return (
    <main className="mx-auto grid min-h-screen max-w-xl content-center gap-4 px-4">
      <Link to="/" className="font-heading text-[28px] font-semibold text-sage no-underline">
        Mona
      </Link>
      <h1>Example data is on its way</h1>
      <p className="text-soft">Soon you’ll be able to look around with an example household before creating an account.</p>
      <div className="flex flex-wrap gap-3">
        <Link to="/signup" className={btn()}>
          Create account
        </Link>
        <Link to="/" className={btn('ghost')}>
          Back
        </Link>
      </div>
    </main>
  )
}
