import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { liveBankStatus } from '~/lib/bank-live.functions'
import { usePlus } from '~/lib/plus'
import { Card, Muted, Pill, Row } from './ui'

/** "Connect your bank": Mona Plus. Says plainly that it's coming, until a provider is set up. */
export function LiveBank() {
  const plus = usePlus()
  const status = useQuery({ queryKey: ['live-bank'], queryFn: () => liveBankStatus(), staleTime: 3_600_000 })
  const ready = (status.data?.providers.length ?? 0) > 0
  return (
    <Card data-testid="live-bank">
      <Row>
        <h2>Connect your bank</h2>
        <Pill tone="joint">{ready ? 'Plus' : 'Coming soon'}</Pill>
      </Row>
      <Muted className="mt-1.5">
        {ready
          ? 'Your transactions arrive by themselves and wait here for you to review, just like a statement. You sign in with your bank through a secure partner; Mona never sees your bank password.'
          : plus.active
            ? 'Live connections are coming to Mona Plus soon: your transactions will arrive by themselves and wait here for review. Until then, uploading a statement works the same way.'
            : 'Coming soon with Mona Plus: your transactions arrive by themselves and wait here for review. Uploading a statement stays free.'}
      </Muted>
      {!plus.active && (
        <Muted className="mt-2">
          <Link to="/profile" hash="plus">
            About Mona Plus
          </Link>
        </Muted>
      )}
    </Card>
  )
}
