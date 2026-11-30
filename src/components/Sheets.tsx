/**
 * One place that shows sheets: the edit forms and "Add spending".
 * Any page can open them with useSheets().
 */
import { createContext, useContext, useState, type FormEvent, type ReactNode } from 'react'
import { z } from 'zod'
import { monthStart, roundMoney } from '~/lib/finance'
import { formatMoney } from '~/lib/format'
import { todayIso } from '~/lib/dates'
import { useChange, useHousehold } from '~/lib/household'
import { HELP } from '~/lib/field-help'
import { Field, Sheet, btn, inputCls, parseAmount } from './ui'

export interface FormField {
  key: string
  label: string
  type?: 'text' | 'number' | 'select' | 'date' | 'textarea'
  value?: string | number | null
  options?: [string, string][]
  placeholder?: string
  hint?: string
  maxLength?: number
  /** Shown behind a circled "i" next to the label. */
  info?: string
}

export type FormValues = Record<string, string | number>

export interface FormConfig {
  title: string
  sub?: ReactNode
  fields: FormField[]
  /** Return an error message to keep the sheet open. */
  onSave: (v: FormValues) => string | void
  onDelete?: () => string | void
  deleteLabel?: string
}

interface SheetsApi {
  openForm(c: FormConfig): void
  openAddSpending(prefill?: { amount?: number; categoryId?: string }): void
}

const Ctx = createContext<SheetsApi>({ openForm: () => {}, openAddSpending: () => {} })
export const useSheets = () => useContext(Ctx)

type Open = { kind: 'form'; config: FormConfig } | { kind: 'add'; amount?: number; categoryId?: string } | null

export function SheetsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<Open>(null)
  const close = () => setOpen(null)
  return (
    <Ctx.Provider value={{ openForm: (config) => setOpen({ kind: 'form', config }), openAddSpending: (p) => setOpen({ kind: 'add', ...p }) }}>
      {children}
      <Sheet open={open !== null} onClose={close} label={open?.kind === 'form' ? open.config.title : 'Add spending'}>
        {open?.kind === 'form' && <FormSheet config={open.config} onDone={close} />}
        {open?.kind === 'add' && <AddSpending amount={open.amount} categoryId={open.categoryId} onDone={close} />}
      </Sheet>
    </Ctx.Provider>
  )
}

function FormSheet({ config: c, onDone }: { config: FormConfig; onDone: () => void }) {
  const [error, setError] = useState('')
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const v: FormValues = {}
    for (const f of c.fields) {
      const raw = String(data.get(f.key) ?? '')
      v[f.key] = f.type === 'number' ? parseAmount(raw) : raw.trim()
    }
    const err = c.onSave(v)
    if (err) setError(err)
    else onDone()
  }
  return (
    <>
      <h2>{c.title}</h2>
      {c.sub ? <p className="mt-1.5 mb-3.5 text-sm text-soft">{c.sub}</p> : <div className="h-3.5" />}
      <form onSubmit={submit} noValidate>
        {c.fields.map((f) => {
          const id = `fs_${f.key}`
          return (
            <Field key={f.key} label={f.label} hint={f.hint} info={f.info} htmlFor={id}>
              {f.type === 'select' ? (
                <select id={id} name={f.key} defaultValue={String(f.value ?? '')} className={inputCls}>
                  {f.options?.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea id={id} name={f.key} className={`${inputCls} min-h-[96px]`} defaultValue={f.value ?? ''} placeholder={f.placeholder} maxLength={f.maxLength ?? 500} />
              ) : (
                <input
                  id={id}
                  name={f.key}
                  className={inputCls}
                  defaultValue={f.value ?? ''}
                  placeholder={f.placeholder}
                  {...(f.type === 'number' ? { type: 'number', inputMode: 'decimal', step: 'any', min: 0 } : f.type === 'date' ? { type: 'date' } : { maxLength: f.maxLength ?? 60 })}
                />
              )}
            </Field>
          )
        })}
        <p className="text-[13px] text-amber" role="alert">
          {error}
        </p>
        <div className="mt-6 flex justify-between gap-3">
          {c.onDelete ? (
            <button
              type="button"
              className={btn('plain', 'md', 'text-rose')}
              onClick={() => {
                const err = c.onDelete?.()
                if (err) setError(err)
                else onDone()
              }}
            >
              {c.deleteLabel ?? 'Remove'}
            </button>
          ) : (
            <button type="button" className={btn('plain')} onClick={onDone}>
              Cancel
            </button>
          )}
          <button type="submit" className={btn()}>
            Save
          </button>
        </div>
      </form>
    </>
  )
}

const Spend = z.object({
  amount: z.number().positive('Enter an amount.').max(100_000, 'That amount looks too large.'),
  categoryId: z.uuid(),
  note: z.string().trim().max(80),
})

function AddSpending({ amount, categoryId, onDone }: { amount?: number; categoryId?: string; onDone: () => void }) {
  const { data } = useHousehold()
  const { change } = useChange()
  const [error, setError] = useState('')
  const today = todayIso()
  const first = monthStart(today)
  const cats = (data?.categories ?? []).filter((c) => c.bucket !== 'fixed')
  const fallback = cats.find((c) => c.bucket === 'variable' && c.name === 'Groceries') ?? cats[0]

  if (!cats.length)
    return (
      <>
        <h2>Add spending</h2>
        <p className="mt-2 mb-4 text-soft">Add a spending category on the Budget page first.</p>
        <button className={btn()} onClick={onDone}>
          Close
        </button>
      </>
    )

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const parsed = Spend.safeParse({ amount: roundMoney(parseAmount(String(f.get('amount')))), categoryId: String(f.get('category')), note: String(f.get('note') ?? '') })
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Please check the form.')
    let date = String(f.get('date') ?? '')
    if (!date || date > today || date < first) date = today
    const cat = cats.find((c) => c.id === parsed.data.categoryId)
    change(
      [{ kind: 'insert', list: 'transactions', row: { id: crypto.randomUUID(), category_id: parsed.data.categoryId, amount: parsed.data.amount, spent_on: date, note: parsed.data.note || null } }],
      { message: `Logged ${formatMoney(parsed.data.amount)} for ${cat?.name ?? 'spending'}` },
    )
    onDone()
  }

  return (
    <>
      <h2>Add spending</h2>
      <p className="mt-1 mb-4 text-sm text-soft">It only reduces its own category.</p>
      <form onSubmit={submit} noValidate>
        <Field label="Amount" htmlFor="fA">
          <input id="fA" name="amount" className={inputCls} type="number" inputMode="decimal" step="0.01" min="0.01" defaultValue={amount || ''} autoFocus />
        </Field>
        <Field label="Category" htmlFor="fC" info={HELP.spendCategory}>
          <select id="fC" name="category" className={inputCls} defaultValue={categoryId ?? fallback?.id}>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Note (optional)" htmlFor="fN">
          <input id="fN" name="note" className={inputCls} maxLength={80} placeholder="e.g. Pizza night" />
        </Field>
        <Field label="Date" htmlFor="fD">
          <input id="fD" name="date" className={inputCls} type="date" min={first} max={today} defaultValue={today} />
        </Field>
        <p className="text-[13px] text-amber" role="alert">
          {error}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className={btn()} type="submit">
            Save
          </button>
          <button className={btn('ghost')} type="button" onClick={onDone}>
            Cancel
          </button>
        </div>
      </form>
    </>
  )
}

export function AddSpendingButton({ className }: { className?: string }) {
  const { openAddSpending } = useSheets()
  return (
    <button type="button" className={className ?? btn()} onClick={() => openAddSpending()}>
      Add spending
    </button>
  )
}
