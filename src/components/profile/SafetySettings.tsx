import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useToast } from '~/components/Toast'
import { Card, Muted, btn } from '~/components/ui'
import { disableLock, enableLock, lockEnabled, lockSupported } from '~/lib/app-lock'
import { NEUTRAL_NAME, appName, setDiscreetCookie } from '~/lib/discreet'
import { useIsDemo, useUserId, type HouseholdData } from '~/lib/household'
import { getBrowserSupabase } from '~/lib/supabase/client'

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

const NOTE_KEY = 'mona-safety-note'

/** Quick exit, discreet mode, the device lock and the credit report check. */
export function SafetySettings({ data }: { data: HouseholdData }) {
  const demo = useIsDemo()
  const toast = useToast()
  const userId = useUserId()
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

  // After the reload below, say what changed.
  useEffect(() => {
    try {
      const note = sessionStorage.getItem(NOTE_KEY)
      if (note) {
        sessionStorage.removeItem(NOTE_KEY)
        toast.show(note)
      }
    } catch {
      /* storage blocked */
    }
  }, [toast])

  /**
   * Saves it, then reloads the page: phone browsers (Chrome on iPhone especially)
   * only pick up a new tab name and icon when a page loads.
   */
  async function setDiscreet(on: boolean) {
    setBusy(true)
    const { error } = await getBrowserSupabase().from('profiles').update({ discreet_mode: on }).eq('user_id', userId)
    if (error) {
      setBusy(false)
      return toast.show('That didn’t save. Please try again.')
    }
    setDiscreetCookie(on)
    const homeScreen = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
    const note = on
      ? homeScreen
        ? `Discreet mode is on. To change the name under the icon on your home screen too, delete the app from your home screen and add it again. It will be called “${NEUTRAL_NAME}”.`
        : `Discreet mode is on. Mona now shows as “${NEUTRAL_NAME}”.`
      : homeScreen
        ? 'Discreet mode is off. To change the name on your home screen back, delete the app from your home screen and add it again.'
        : 'Discreet mode is off.'
    try {
      sessionStorage.setItem(NOTE_KEY, note)
    } catch {
      /* the change still happened */
    }
    window.location.reload()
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
    <Card id="safety" className="scroll-mt-20">
      <h2>Safety and privacy</h2>
      <Muted className="mt-1.5">
        <b className="font-semibold text-ink">Quick exit</b> is at the top of every screen. It hides Mona straight away, opens a weather search and signs you out on this phone, so going back doesn’t open Mona. On a keyboard, press Esc twice.
      </Muted>
      <div className="mt-2">
        <Toggle
          id="discreet"
          label="Discreet mode"
          sub={`Shows “${NEUTRAL_NAME}” and a plain icon instead of Mona, in the browser tab and in the app. Notifications never show amounts, and in discreet mode they don’t mention money at all. If Mona is already on your home screen, delete it and add it again to change the name there.`}
          on={discreet}
          disabled={demo || busy}
          onChange={(on) => void setDiscreet(on)}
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
