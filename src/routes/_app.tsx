import { useEffect, useState } from 'react'
import { Link, Outlet, createFileRoute, redirect, useLocation } from '@tanstack/react-router'
import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { Icon, type IconName } from '~/components/Icon'
import { SheetsProvider } from '~/components/Sheets'
import { Sheet, btn, linkBtn } from '~/components/ui'
import { getViewer } from '~/lib/auth.functions'
import { leaveDemo, resetDemo } from '~/lib/demo'
import { appName, isDiscreetCookie, setDiscreetCookie } from '~/lib/discreet'
import { debtMinimumOps, useChange, useHousehold, useIsDemo } from '~/lib/household'
import { signOut } from '~/lib/sign-out'

/** Everything inside the signed-in app. The user is checked on the server before each page. */
export const Route = createFileRoute('/_app')({
  beforeLoad: async () => {
    const user = await getViewer()
    if (!user) throw redirect({ to: '/login', replace: true })
    if (user.needsCode) throw redirect({ to: '/verify', replace: true })
    if (!user.onboarded) throw redirect({ to: '/onboarding', replace: true })
    return { user }
  },
  component: AppLayout,
})

type To = '/home' | '/budget' | '/afford' | '/mona' | '/bank' | '/goals' | '/plan' | '/documents' | '/money' | '/checklist' | '/credit' | '/learn' | '/profile'
const NAV: [To, IconName, string][] = [
  ['/home', 'home', 'Home'],
  ['/budget', 'budget', 'Budget'],
  ['/afford', 'afford', 'Can I afford it?'],
  ['/mona', 'mona', 'Ask Mona'],
  ['/bank', 'bank', 'Bank & imports'],
  ['/goals', 'goals', 'Goals'],
  ['/plan', 'plan', 'Plan ahead'],
  ['/documents', 'documents', 'Documents'],
  ['/money', 'money', 'My financial life'],
  ['/checklist', 'checklist', 'Action checklist'],
  ['/credit', 'checklist', 'Credit report check'],
  ['/learn', 'learn', 'Learn'],
  ['/profile', 'profile', 'Profile'],
]
const TABS: [To, IconName, string][] = [
  ['/home', 'home', 'Home'],
  ['/budget', 'budget', 'Budget'],
  ['/afford', 'afford', 'Afford'],
  ['/mona', 'mona', 'Mona'],
]
const MORE = NAV.filter(([to]) => !TABS.some(([t]) => t === to))

function AppLayout() {
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const [more, setMore] = useState(false)
  const household = useHousehold()
  const { change, pending } = useChange()
  const review = household.data?.reviewCount ?? 0

  // Marks the page while changes are saving (end-to-end tests wait for it to clear).
  const saving = useIsMutating() > 0
  useEffect(() => {
    if (saving) document.documentElement.dataset.saving = 'true'
    else delete document.documentElement.dataset.saving
  }, [saving])

  // Keep "Minimum debt payments" in step with her debts, even if an earlier save was cut short.
  useEffect(() => {
    if (!household.data || pending || household.isFetching) return
    const fix = debtMinimumOps(household.data)
    if (fix.length) change(fix)
  }, [household.data, household.isFetching, pending, change])
  const demo = useIsDemo()
  // Discreet mode follows her profile; the cookie lets this device start neutral next time.
  const discreet = !demo && !!household.data?.profile.discreet_mode
  useEffect(() => {
    if (demo || !household.data) return
    if (isDiscreetCookie(document.cookie) !== discreet) setDiscreetCookie(discreet)
  }, [demo, discreet, household.data])
  const label = (to: To, text: string) => (discreet && to === '/mona' ? 'Assistant' : text)
  const out = () => {
    if (!demo) return void signOut(queryClient)
    // Leaving the example: forget it and go back to the start. Nothing was saved.
    queryClient.clear()
    leaveDemo()
    window.location.replace('/')
  }
  const resetExample = () => {
    resetDemo()
    void queryClient.invalidateQueries()
  }
  const badge = (to: To) => (to === '/bank' && review > 0 ? <span className="ml-auto rounded-full bg-amber px-2 py-px text-xs font-bold text-[light-dark(#fff,#1a1c19)]">{review}</span> : null)

  return (
    <SheetsProvider>
      <div className="grid min-h-screen md:grid-cols-[228px_minmax(0,1fr)]">
        <nav aria-label="Main" className="sticky top-0 hidden h-screen flex-col gap-0.5 overflow-auto border-r border-line px-3.5 py-[26px] md:flex">
          <Link to="/home" className="px-3 pb-[18px] font-heading text-[28px] font-semibold text-sage no-underline">
            {appName(discreet)}
          </Link>
          {NAV.map(([to, icon, text]) => (
            <Link key={to} to={to} className="flex min-h-11 items-center gap-2.5 rounded-[10px] px-3 py-2.5 font-medium text-ink no-underline" activeProps={{ className: 'bg-sage-bg !text-sage' }}>
              <Icon name={icon} />
              {label(to, text)}
              {badge(to)}
            </Link>
          ))}
          <button type="button" onClick={out} className="mt-auto min-h-11 rounded-[10px] px-3 text-left font-medium text-soft">
            {demo ? 'Leave example' : 'Sign out'}
          </button>
        </nav>

        <main className="w-full max-w-[1100px] px-4 pb-[120px] sm:px-[clamp(16px,4vw,44px)]">
          <Link to="/home" className="block pt-4 font-heading text-2xl font-semibold text-sage no-underline md:hidden">
            {appName(discreet)}
          </Link>
          {demo && (
            <div role="note" className="mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-[12px] bg-slate-bg px-3.5 py-2.5 text-sm text-slate md:mt-6">
              <span>
                You’re looking at <b className="font-semibold text-ink">example data</b> for Sarah’s household. Changes stay until you reload.
              </span>
              <span className="flex-1" />
              <button type="button" className={linkBtn} onClick={resetExample}>
                Reset
              </button>
              <a href="/signup" onClick={() => leaveDemo()} className={btn('solid', 'sm')}>
                Create account
              </a>
            </div>
          )}
          <div className="pt-6 md:pt-16">
            <Outlet />
          </div>
        </main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-card px-1 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] md:hidden">
        {TABS.map(([to, icon, text]) => (
          <Link key={to} to={to} className="flex min-h-12 flex-1 flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold text-soft no-underline" activeProps={{ className: '!text-sage' }}>
            <Icon name={icon} />
            {label(to, text)}
          </Link>
        ))}
        <button type="button" onClick={() => setMore(true)} className={`flex min-h-12 flex-1 flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold ${MORE.some(([to]) => pathname.startsWith(to)) ? 'text-sage' : 'text-soft'}`}>
          <Icon name="more" />
          More{review > 0 ? ` (${review})` : ''}
        </button>
      </nav>

      <Sheet open={more} onClose={() => setMore(false)} label="More">
        <h2>More</h2>
        <div className="mt-3 grid gap-1">
          {MORE.map(([to, icon, text]) => (
            <Link key={to} to={to} onClick={() => setMore(false)} className="flex min-h-12 items-center gap-3 rounded-[12px] px-2 font-medium text-ink no-underline">
              <Icon name={icon} />
              {label(to, text)}
              {badge(to)}
            </Link>
          ))}
        </div>
        <div className="mt-4 flex justify-between gap-3">
          <button type="button" className={btn('plain')} onClick={out}>
            {demo ? 'Leave example' : 'Sign out'}
          </button>
          <button type="button" className={btn('ghost')} onClick={() => setMore(false)}>
            Close
          </button>
        </div>
      </Sheet>
    </SheetsProvider>
  )
}
