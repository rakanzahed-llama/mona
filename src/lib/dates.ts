import type { IsoDate } from './finance'

/** Today in her own time zone, as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): IsoDate {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const asDate = (iso: IsoDate) => new Date(`${iso}T00:00:00`)

/** "Nov 18" */
export const shortDate = (iso: IsoDate) => asDate(iso).toLocaleString('en-US', { month: 'short', day: 'numeric' })

/** "Wednesday, November 18" */
export const longDate = (iso: IsoDate) => asDate(iso).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

/** "November" */
export const monthName = (iso: IsoDate) => asDate(iso).toLocaleString('en-US', { month: 'long' })

/** 1st, 2nd, 3rd, 11th, 22nd */
export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'
  return `${n}${s}`
}

export const inDays = (n: number) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`)

/** "11 months", "2 years" */
export const duration = (months: number) => (months > 24 ? `${Math.round(months / 12)} years` : `${months} month${months === 1 ? '' : 's'}`)
