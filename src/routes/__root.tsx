/// <reference types="vite/client" />
import { useEffect, type ReactNode } from 'react'
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router'
import { AppLock } from '~/components/AppLock'
import { QuickExit, quickExitScript } from '~/components/QuickExit'
import { lockScript } from '~/lib/app-lock'
import { APP_ICON, discreetScript } from '~/lib/discreet'
import type { RouterContext } from '~/router'
import appCss from '~/styles/app.css?url'

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'referrer', content: 'no-referrer' },
      { title: 'Mona' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
      },
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: APP_ICON, id: 'app-icon' },
    ],
    // Run before the first paint: quick exit, the app lock cover and discreet mode.
    scripts: [{ children: quickExitScript }, { children: lockScript }, { children: discreetScript }],
  }),
  shellComponent: RootDocument,
  component: () => <Outlet />,
})

function RootDocument({ children }: { children: ReactNode }) {
  // Marks the page as ready to use once the app has loaded (end-to-end tests wait for it).
  useEffect(() => {
    document.documentElement.dataset.ready = 'true'
  }, [])
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <QuickExit />
        {children}
        <AppLock />
        <Scripts />
      </body>
    </html>
  )
}
