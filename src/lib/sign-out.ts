import type { QueryClient } from '@tanstack/react-query'
import { turnOffReminders } from '~/lib/push-client'
import { getBrowserSupabase } from '~/lib/supabase/client'

/** Remove everything this app keeps in the browser: storage, caches and IndexedDB. */
export async function wipeBrowserData(): Promise<void> {
  try {
    localStorage.clear()
  } catch {
    /* storage blocked */
  }
  try {
    sessionStorage.clear()
  } catch {
    /* storage blocked */
  }
  try {
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((k) => caches.delete(k)))
    }
  } catch {
    /* caches unavailable */
  }
  try {
    const dbs = (await indexedDB.databases?.()) ?? []
    for (const db of dbs) if (db.name) indexedDB.deleteDatabase(db.name)
  } catch {
    /* IndexedDB unavailable */
  }
}

/**
 * Sign out on this device and clear all cached data, then hard-navigate so
 * nothing survives in memory. Back does not return to the signed-in page.
 */
export async function signOut(queryClient: QueryClient): Promise<void> {
  await queryClient.cancelQueries()
  queryClient.clear()
  // Someone else may use this device next: stop her reminders on it.
  await turnOffReminders(getBrowserSupabase()).catch(() => undefined)
  // Clear the device first: once the session ends, a page guard may move to sign-in
  // straight away, and nothing of hers should be left at that moment.
  await wipeBrowserData()
  try {
    await getBrowserSupabase().auth.signOut({ scope: 'local' })
  } catch {
    /* offline: the session cookies are still removed by signOut's local scope */
  }
  window.location.replace('/login')
}
