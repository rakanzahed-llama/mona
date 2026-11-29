/**
 * Demo mode: Sarah's example household, kept only in this browser tab's memory.
 * Nothing in demo mode is ever sent to the database. Reloading starts fresh.
 */
import { todayIso } from './dates'
import { DEMO_CHECKLIST_DONE, buildDemoHousehold } from './fixtures/demo'
import type { HouseholdData } from './household-data'

export const DEMO_COOKIE = 'mona_demo'

let data: HouseholdData | null = null
let checklist: Set<string> | null = null

export function getDemoData(): HouseholdData {
  data ??= buildDemoHousehold(todayIso())
  return data
}

export function setDemoData(next: HouseholdData): void {
  data = next
}

export function getDemoChecklist(): Set<string> {
  checklist ??= new Set(DEMO_CHECKLIST_DONE)
  return checklist
}

/** Back to the original example. */
export function resetDemo(): void {
  data = null
  checklist = null
}

/** Ends demo mode in this browser: forget the example and drop the cookie. */
export function leaveDemo(): void {
  resetDemo()
  document.cookie = `${DEMO_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
}
