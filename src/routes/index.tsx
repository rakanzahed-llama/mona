import { Link, createFileRoute } from '@tanstack/react-router'
import { LegalLinks } from '~/components/LegalPage'
import { btn } from '~/components/ui'
import { affordCheck, monthSpending } from '~/lib/finance'
import { SARAH_TODAY, sarah } from '~/lib/fixtures/sarah'
import { formatMoney as fmt } from '~/lib/format'

export const Route = createFileRoute('/')({
  head: () => ({ meta: [{ title: 'Mona · Know what you can spend' }] }),
  component: Landing,
})

// The preview card shows the example household, worked out by finance.ts.
const example = sarah()
const s = monthSpending(example, SARAH_TODAY)
const meal = affordCheck(example, SARAH_TODAY, 45, 'dine')

const FEATURES: [string, string][] = [
  ['One honest number', 'Your flexible spending, worked out after essentials and savings, so you never count the same dollar twice.'],
  ['You choose what counts', 'Connect your bank and every transaction waits for you. Include it, or leave it out. Joint items never sneak into your own numbers.'],
  ['Ask Mona', 'Ask in plain words. Mona checks your real numbers, and nothing changes until you tap Confirm.'],
]

function Landing() {
  return (
    <main className="grid min-h-screen content-center px-[max(5vw,16px)] py-16">
      <div className="mx-auto grid w-full max-w-[1100px] items-center gap-[clamp(24px,5vw,64px)] sm:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
        <div>
          <div className="pb-[22px] font-heading text-[28px] font-semibold text-sage">Mona</div>
          <h1 className="text-[clamp(36px,5.4vw,58px)] leading-[1.04]">Know what you can spend. Feel steady again.</h1>
          <p className="mt-[18px] mb-[26px] max-w-[46ch] text-lg text-soft">
            A calm money companion for women running the household on their own after separation, divorce, loss or any big change. Bills, support payments, and what’s yours versus what’s joint, all in one place.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/signup" className={btn()}>
              Create account
            </Link>
            {/* A full page load: /demo turns on demo mode on the server, then opens Home. */}
            <a href="/demo" className={btn('ghost')}>
              Look around with example data
            </a>
          </div>
          <p className="mt-4 text-sm text-soft">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
        <div className="rounded-[24px] border border-line bg-card p-6 shadow-[0_24px_60px_-30px_rgb(60_50_30/.35)]" aria-hidden="true">
          <div className="text-sm font-medium text-soft">Left to spend this month</div>
          <div className="mt-1.5 mb-1 font-heading text-[40px] leading-[1.05] font-medium sm:text-[52px]">{fmt(s.leftThisMonth)}</div>
          <div className="relative mt-2.5 mb-1.5 h-2.5 rounded-full bg-line">
            <i className="absolute inset-y-0 left-0 rounded-full bg-sage" style={{ width: `${Math.min(100, (s.flexibleSpent / s.plan.flexibleAllowance) * 100)}%` }} />
          </div>
          <p className="mb-[18px] text-sm text-soft">Bills, groceries, transport and savings already set aside</p>
          <div className="rounded-[18px] rounded-bl-md border border-line bg-card px-4 py-3">
            Yes, dinner out tonight fits. A $45 meal leaves you <b>{fmt(meal.week.after)}</b> for the rest of this week.
          </div>
        </div>
      </div>
      <div className="mx-auto mt-12 grid w-full max-w-[1100px] gap-[18px] sm:grid-cols-3">
        {FEATURES.map(([t, d]) => (
          <div key={t}>
            <h3 className="mb-1">{t}</h3>
            <p className="text-sm text-soft">{d}</p>
          </div>
        ))}
      </div>
      <LegalLinks className="mx-auto mt-12 w-full max-w-[1100px]" />
    </main>
  )
}
