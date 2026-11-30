import { z } from 'zod'

/** Where to go after signing in, for the helper flow. Only these two places, so it can't be used to redirect elsewhere. */
export const Next = z.object({ next: z.enum(['helper', 'shared']).optional().catch(undefined) })
export type NextPlace = z.infer<typeof Next>['next']
export const nextPath = (n: NextPlace): '/helper' | '/shared' | '/home' => (n === 'helper' ? '/helper' : n === 'shared' ? '/shared' : '/home')
