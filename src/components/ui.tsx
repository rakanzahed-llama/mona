/** Small building blocks matching the prototype's CSS. */
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { evenPace, paceStatus, type IsoDate, type Owner } from '~/lib/finance'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export type BtnVariant = 'solid' | 'ghost' | 'plain'
export function btn(variant: BtnVariant = 'solid', size: 'md' | 'sm' = 'md', extra?: string) {
  return cx(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-45',
    size === 'md' ? 'min-h-11 px-[18px] py-2.5' : 'min-h-9 px-3.5 py-1.5 text-sm',
    variant === 'solid' && 'border-sage bg-sage text-[light-dark(#fff,#14201a)]',
    variant === 'ghost' && 'border-sage bg-transparent text-sage',
    variant === 'plain' && 'border-line bg-transparent text-ink',
    extra,
  )
}

export const linkBtn = 'min-h-9 bg-transparent px-1 py-1.5 font-semibold text-sage underline underline-offset-3'
export const smallLink = 'min-h-7 bg-transparent p-0 text-[13px] font-semibold text-sage underline underline-offset-3'
export const inputCls = 'min-h-[46px] w-full rounded-[12px] border border-line bg-bg px-3 py-2.5 text-base'

export function Card({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cx('rounded-[18px] border border-line bg-card p-5', className)} {...p} />
}

export function Grid({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cx('grid gap-4 sm:grid-cols-2', className)} {...p} />
}

/** Vertical rhythm for a page: 16px between cards, grids and alerts. */
export function Stack({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cx('grid gap-4', className)} {...p} />
}

export const Label = ({ children }: { children: ReactNode }) => <div className="text-sm font-medium text-soft">{children}</div>
export const Muted = ({ children, className }: { children: ReactNode; className?: string }) => <p className={cx('text-sm text-soft', className)}>{children}</p>

export function Big({ children, small }: { children: ReactNode; small?: ReactNode }) {
  return (
    <div className="mt-1.5 mb-1 font-heading text-[40px] leading-[1.05] font-medium sm:text-[clamp(38px,5vw,52px)]">
      {children} {small && <small className="font-sans text-base text-soft">{small}</small>}
    </div>
  )
}

export function Head({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-[22px] flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1>{title}</h1>
        {sub && <p className="mt-1.5 text-soft">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export function Row({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cx('flex flex-wrap items-center justify-between gap-3', className)} {...p} />
}

/** Progress bar. With `today`, colours by pace and can show the even-pace marker. */
export function Bar({ spent, limit, today, pace, height = 10 }: { spent: number; limit: number; today?: IsoDate; pace?: boolean; height?: number }) {
  const status = today ? paceStatus(spent, limit, today) : 'ok'
  const pct = Math.min(100, limit > 0 ? (spent / limit) * 100 : spent > 0 ? 100 : 0)
  return (
    <div className="relative mt-2.5 mb-1.5 rounded-full bg-line" style={{ height }}>
      <i className={cx('absolute inset-y-0 left-0 rounded-full motion-safe:transition-[width] motion-safe:duration-500', status === 'ok' ? 'bg-sage' : status === 'ahead' ? 'bg-amber' : 'bg-rose')} style={{ width: `${pct}%` }} />
      {pace && today && <span className="absolute -top-[3px] -bottom-[3px] w-0.5 bg-ink opacity-45" style={{ left: `${evenPace(today) * 100}%` }} title="Where you’d be if spending evenly" />}
    </div>
  )
}

const OWNER_LABEL: Record<Owner, string> = { mine: 'Mine', joint: 'Joint', former_partner: 'Former partner' }
export const ownerLabel = (o: Owner) => OWNER_LABEL[o]

export function Pill({ tone, children }: { tone: 'mine' | 'joint' | 'ex' | 'ok' | 'warn' | 'over'; children: ReactNode }) {
  const t = { mine: 'bg-sage-bg text-sage', ok: 'bg-sage-bg text-sage', joint: 'bg-slate-bg text-slate', ex: 'bg-amber-bg text-amber', warn: 'bg-amber-bg text-amber', over: 'bg-rose-bg text-rose' }[tone]
  return <span className={cx('inline-block rounded-full px-[9px] py-[3px] text-xs font-semibold whitespace-nowrap', t)}>{children}</span>
}

export function OwnerPill({ owner }: { owner: Owner }) {
  return <Pill tone={owner === 'mine' ? 'mine' : owner === 'joint' ? 'joint' : 'ex'}>{ownerLabel(owner)}</Pill>
}

export function Alert({ tone = 'warn', children, actions, more }: { tone?: 'warn' | 'ok' | 'info' | 'over'; children: ReactNode; actions?: ReactNode; more?: ReactNode }) {
  const bg = { warn: 'bg-amber-bg', ok: 'bg-sage-bg', info: 'bg-slate-bg', over: 'bg-rose-bg' }[tone]
  return (
    <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[14px] px-[18px] py-3.5', bg)}>
      <div className="flex-[1_1_260px]">{children}</div>
      {actions}
      {more}
    </div>
  )
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="m-0 mt-2 list-none p-0 [&>li]:flex [&>li]:items-center [&>li]:justify-between [&>li]:gap-3 [&>li]:border-t [&>li]:border-line [&>li]:py-3 [&>li:first-child]:border-t-0">{children}</ul>
}

export const Amt = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx('flex-none text-right font-semibold whitespace-nowrap', className)}>{children}</div>

export function Disclaimer() {
  return <p className="mt-8 text-center text-xs text-soft">General information, not financial or legal advice.</p>
}

/** A circled "i" that opens a short explanation. Tap again (or anywhere on it) to close. */
export function InfoButton({ open, onToggle, controls, describedBy }: { open: boolean; onToggle: () => void; controls: string; describedBy?: string }) {
  // A neutral name, so a field's label still finds only the field. The label it explains is its description.
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      aria-describedby={describedBy}
      aria-label="What does this mean?"
      className={cx('-my-2 inline-grid size-9 flex-none place-items-center rounded-full', open ? 'text-sage' : 'text-soft')}
    >
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="8.25" stroke="currentColor" strokeWidth="1.5" fill={open ? 'currentColor' : 'none'} fillOpacity={open ? 0.12 : 0} />
        <path d="M10 9v5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="10" cy="6.2" r="1.05" fill="currentColor" />
      </svg>
    </button>
  )
}

/** The explanation an InfoButton opens. */
export function InfoText({ id, open, children }: { id: string; open: boolean; children: ReactNode }) {
  if (!open) return null
  return (
    <p id={id} className="rounded-[12px] bg-sage-bg px-3 py-2 text-sm text-ink">
      {children}
    </p>
  )
}

export function Field({ label, hint, htmlFor, info, children }: { label: ReactNode; hint?: ReactNode; htmlFor: string; info?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const infoId = `${htmlFor}-info`
  return (
    <div className="mb-3.5 grid gap-1.5">
      <div className="flex items-center gap-0.5">
        <label id={`${htmlFor}-label`} htmlFor={htmlFor} className="text-sm font-semibold">
          {label}
        </label>
        {info ? <InfoButton open={open} onToggle={() => setOpen((o) => !o)} controls={infoId} describedBy={`${htmlFor}-label`} /> : null}
      </div>
      {info ? (
        <InfoText id={infoId} open={open}>
          {info}
        </InfoText>
      ) : null}
      {children}
      {hint && <span className="text-sm text-soft">{hint}</span>}
    </div>
  )
}

/** Modal sheet built on <dialog>: focus stays inside, Escape closes it. */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className="m-auto max-h-[90vh] w-[min(480px,calc(100%-32px))] overflow-auto rounded-[22px] bg-card p-[22px] text-ink backdrop:bg-[rgb(20_20_16/.42)]"
    >
      {open && children}
    </dialog>
  )
}

/** Parses a typed amount: "$1,200.50" -> 1200.5. Empty or invalid -> 0. */
export function parseAmount(v: string): number {
  const n = parseFloat(v.replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}
