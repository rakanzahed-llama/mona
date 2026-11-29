import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useToast } from '~/components/Toast'
import { Card, Muted, btn } from '~/components/ui'
import { disableLock, enableLock, lockEnabled, lockSupported } from '~/lib/app-lock'
import { NEUTRAL_NAME, appName, setDiscreetCookie } from '~/lib/discreet'
import { useChange, useIsDemo, type HouseholdData } from '~/lib/household'

function Toggle({ id, label, sub, on, disabled, onChange }: { id: string; label: string; sub: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 border-t border-line py-3.5 first-of-type:border-t-0">
      <input id={id} type="checkbox" role="switch" className="mt-0.5 size-[22px] flex-none accent-sage" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="mt-0.5 block text-sm text-soft">{sub}</span>
      </span>
    </label>
  )
}

/** Quick exit, discreet mode, the device lock and the credit report check. */
export function SafetySettings({ data }: { data: HouseholdData }) {
  const demo = useIsDemo()
  const toast = useToast()
  const { change } = useChange()
  const [supported, setSupported] = useState<boolean | null>(null)
  const [locked, setLocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const discreet = data.profile.discreet_mode

  useEffect(() => {
    let live = true
    void lockSupported().then((ok) => {
      if (!live) return
      setSupported(ok)
      setLocked(lockEnabled())
    })
    return () => {
      live = false
    }
  }, [])

  function setDiscreet(on: boolean) {
    setDiscreetCookie(on)
    change([{ kind: 'profile', patch: { discreet_mode: on } }], { message: on ? `Discreet mode on. Mona now shows as “${NEUTRAL_NAME}”.` : 'Discreet mode off' })
  }

  async function setLock(on: boolean) {
    if (!on) {
      disableLock()
      setLocked(false)
      toast.show('Lock turned off on this device')
      return
    }
    setBusy(true)
    const ok = await enableLock(appName(discreet))
    setBusy(false)
    setLocked(ok)
    toast.show(ok ? 'Lock turned on for this device' : 'The lock wasn’t set up. Nothing changed.')
  }

  return (
    <Card>
      <h2>Safety and privacy</h2>
      <Muted className="mt-1.5">
        <b className="font-semibold text-ink">Quick exit</b> is at the top of every screen. It hides Mona straight away and opens a weather search. On a keyboard, press Esc twice.
      </Muted>
      <div className="mt-2">
        <Toggle
          id="discreet"
          label="Discreet mode"
          sub={`Shows “${NEUTRAL_NAME}” and a plain icon instead of Mona, in the browser tab and in the app. Notifications never show amounts, and in discreet mode they don’t mention money at all.`}
          on={discreet}
          disabled={demo}
          onChange={setDiscreet}
        />
        <Toggle
          id="lock"
          label="Lock with Face ID or passcode"
          sub={
            supported === false
              ? 'This device or browser can’t do this. On a phone, add Mona to your home screen or use Safari or Chrome.'
              : 'Asks for Face ID, your fingerprint or your device passcode when Mona opens, and after a minute away. Only on this device.'
          }
          on={locked}
          disabled={demo || busy || !supported}
          onChange={(on) => void setLock(on)}
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Link to="/credit" className={btn('ghost', 'sm')}>
          Check your credit report
        </Link>
      </div>
    </Card>
  )
}
