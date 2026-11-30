import { createServerFn } from '@tanstack/react-start'
import { liveProviders } from './bank-live.server'

/** Which live bank providers this server can offer (none until one is set up). */
export const liveBankStatus = createServerFn({ method: 'GET' }).handler(async () => ({
  providers: liveProviders().map((p) => ({ id: p.id, label: p.label, countries: [...p.countries] })),
}))
