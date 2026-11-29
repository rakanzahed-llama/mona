import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { Card, Field, Muted, Pill, Row, btn, inputCls } from '~/components/ui'
import { useIsDemo, useUserId } from '~/lib/household'
import { getBrowserSupabase } from '~/lib/supabase/client'

const Code = z
  .string()
  .transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  .pipe(z.string().min(8, 'Check the code and try again.').max(32, 'Check the code and try again.'))

const Result = z.union([z.object({ ok: z.literal(true), plus_until: z.string() }), z.object({ ok: z.literal(false), reason: z.string() })])

const REASON: Record<string, string> = {
  invalid: 'That code wasn’t recognised. Check it and try again.',
  expired: 'That code has expired.',
  used_up: 'That code has already been used as many times as it allows.',
  already_used: 'You’ve already used this code.',
  too_many_attempts: 'Too many tries. Please wait an hour and try again.',
}

const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

/** Mona Plus status, and "Redeem a code". Redeeming happens in the database, which checks the code. */
export function MonaPlus() {
  const demo = useIsDemo()
  const userId = useUserId()
  const qc = useQueryClient()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const key = ['plus', userId]

  const plus = useQuery({
    queryKey: key,
    enabled: !demo,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await getBrowserSupabase().from('plus_redemptions').select('plus_until').order('plus_until', { ascending: false }).limit(1)
      if (error) throw error
      const until = data[0]?.plus_until ?? null
      return until && new Date(until) > new Date() ? until : null
    },
  })

  async function redeem(e: FormEvent) {
    e.preventDefault()
    setError('')
    setDone('')
    const parsed = Code.safeParse(code)
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check the code and try again.')
    setBusy(true)
    try {
      const { data, error } = await getBrowserSupabase().rpc('redeem_plus_code', { p_code: parsed.data })
      if (error) throw error
      const r = Result.parse(data)
      if (r.ok) {
        setCode('')
        setDone(`Mona Plus is on until ${longDate(r.plus_until)}.`)
        await qc.invalidateQueries({ queryKey: key })
      } else setError(REASON[r.reason] ?? REASON.invalid!)
    } catch {
      setError('That didn’t work. Please check your connection and try again.')
    }
    setBusy(false)
  }

  return (
    <Card>
      <Row>
        <h2>Mona Plus</h2>
        {plus.data && <Pill tone="ok">Active</Pill>}
      </Row>
      <Muted className="mt-1.5">{demo ? 'Codes can be used with your own account.' : plus.data ? `Active until ${longDate(plus.data)}.` : 'Have a code from a support organisation or a friend? Enter it here.'}</Muted>
      {!demo && (
        <form onSubmit={(e) => void redeem(e)} noValidate className="mt-3">
          <Field label="Redeem a code" htmlFor="plus-code">
            <div className="flex gap-2">
              <input id="plus-code" className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={64} placeholder="e.g. MONA-2026-ABCD" />
              <button type="submit" className={btn('solid', 'md', 'flex-none')} disabled={busy || !code.trim()}>
                {busy ? 'Checking…' : 'Redeem'}
              </button>
            </div>
          </Field>
          <p className="text-[13px] text-amber" role="alert">
            {error}
          </p>
          <p className="text-[13px] text-sage" aria-live="polite">
            {done}
          </p>
        </form>
      )}
    </Card>
  )
}
