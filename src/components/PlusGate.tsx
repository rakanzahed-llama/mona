import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { PLUS_FEATURES, usePlus } from '~/lib/plus'
import { Card, Muted, Pill, Row, btn } from './ui'

/** Shows `children` with Mona Plus; otherwise a calm note about what Plus adds and how to get it. */
export function PlusGate({ feature, children }: { feature: string; children: ReactNode }) {
  const plus = usePlus()
  if (!plus.loaded) return <Card aria-busy="true"><p className="text-soft">Loading…</p></Card>
  if (plus.active) return <>{children}</>
  return <PlusNote feature={feature} />
}

export function PlusNote({ feature }: { feature: string }) {
  return (
    <Card data-testid="plus-note">
      <Row>
        <h2>{feature} is part of Mona Plus</h2>
        <Pill tone="joint">Plus</Pill>
      </Row>
      <Muted className="mt-1.5">Everything you need to see where you stand stays free. Plus adds:</Muted>
      <ul className="mt-2 list-disc pl-5 text-sm">
        {PLUS_FEATURES.map(([t, d]) => (
          <li key={t} className="mt-1">
            <b className="font-semibold">{t}</b>: {d}
          </li>
        ))}
      </ul>
      <Muted className="mt-3">Many legal aid and support organisations give Mona Plus codes. If you have one, enter it on your Profile.</Muted>
      <Link to="/profile" hash="plus" className={btn('solid', 'sm', 'mt-3')}>
        Redeem a code
      </Link>
    </Card>
  )
}

export function PlusPill() {
  return <Pill tone="joint">Plus</Pill>
}
