import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import { z } from 'zod'
import { leaveDemo } from '~/lib/demo'
import { nextPath, type NextPlace } from '~/lib/next'
import { getBrowserSupabase } from '~/lib/supabase/client'

const Email = z.email('Please enter a valid email address.')
const Password = z.string().min(10, 'Please use at least 10 characters.').max(72, 'Please use 72 characters or fewer.')
const FirstName = z.string().trim().min(1, 'Please tell us what to call you.').max(80)

const inputCls =
  'min-h-[46px] w-full rounded-[12px] border border-line bg-bg px-3 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-sage'
const btnCls =
  'inline-flex min-h-11 w-full items-center justify-center rounded-full border border-sage bg-sage px-5 py-2.5 font-semibold text-[light-dark(#fff,#14201a)] disabled:opacity-45'
const ghostCls =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-transparent px-5 py-2.5 font-semibold text-ink disabled:opacity-45'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-3.5 grid gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </label>
  )
}

export function AuthShell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen justify-items-center px-4 pt-16 pb-16">
      <div className="w-full max-w-[440px]">
        <Link to="/" className="font-heading text-[28px] font-semibold text-sage no-underline">
          Mona
        </Link>
        <h1 className="mt-6 mb-2">{title}</h1>
        <p className="mb-6 text-soft">{sub}</p>
        <div className="rounded-[18px] border border-line bg-card p-5">{children}</div>
      </div>
    </main>
  )
}

export function AuthForm({ mode, next }: { mode: 'login' | 'signup'; next?: NextPlace }) {
  const router = useRouter()
  const [firstName, setFirstName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const parsed = z
      .object({ email: Email, password: Password, firstName: mode === 'signup' ? FirstName : z.string() })
      .safeParse({ email, password, firstName })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check the form.')
      return
    }
    setBusy(true)
    const supabase = getBrowserSupabase()
    const { data, error: err } =
      mode === 'signup'
        ? await supabase.auth.signUp({
            email: parsed.data.email,
            password: parsed.data.password,
            options: {
              data: { first_name: parsed.data.firstName },
              emailRedirectTo: `${window.location.origin}/auth/callback`,
            },
          })
        : await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password })
    setBusy(false)
    if (err) {
      // Keep the message general so it doesn't reveal whether an account exists.
      if (err.status === 429) setError('Too many tries in a short time. Please wait a few minutes and try again.')
      else setError(mode === 'login' ? 'That email and password don’t match. Please try again.' : err.message)
      return
    }
    if (!data.session) {
      setNotice(next ? 'Check your email for a link to confirm your account. Once confirmed, open the invite link again.' : 'Check your email for a link to confirm your account. You can close this page.')
      return
    }
    leaveDemo() // her own account replaces the example household
    await router.invalidate()
    await router.navigate({ to: nextPath(next), replace: true })
  }

  async function google() {
    setError(null)
    const { error: err } = await getBrowserSupabase().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
    if (err) setError('Google sign-in isn’t available right now. Please use email instead.')
  }

  if (notice) return <p role="status">{notice}</p>

  return (
    <>
      <form onSubmit={onSubmit} noValidate>
        {mode === 'signup' && (
          <Field label="First name">
            <input className={inputCls} value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" />
          </Field>
        )}
        <Field label="Email">
          <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </Field>
        <Field label="Password">
          <input
            className={inputCls}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          />
        </Field>
        {error && (
          <p role="alert" className="mb-3.5 rounded-[12px] bg-rose-bg px-3.5 py-2.5 text-sm text-rose">
            {error}
          </p>
        )}
        {mode === 'signup' && (
          <p className="mb-3.5 text-sm text-soft">
            By creating an account, you agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy policy</Link>.
          </p>
        )}
        <button className={btnCls} disabled={busy}>
          {busy ? 'One moment…' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <div className="my-4 text-center text-sm text-soft">or</div>
      <button type="button" className={ghostCls} onClick={google}>
        Continue with Google
      </button>
      <p className="mt-5 text-center text-sm text-soft">
        {mode === 'signup' ? (
          <>
            Already have an account? <Link to="/login" search={{ next }}>Sign in</Link>
          </>
        ) : (
          <>
            New here? <Link to="/signup" search={{ next }}>Create an account</Link>
          </>
        )}
      </p>
    </>
  )
}
