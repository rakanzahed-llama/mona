import { useSyncExternalStore } from 'react'

/** Which lessons she has opened, kept on this device only (nothing about her money). */
const KEY = 'mona_lessons_read'
const listeners = new Set<() => void>()
let cache: string | null = null

function raw(): string {
  try {
    return localStorage.getItem(KEY) ?? '[]'
  } catch {
    return '[]'
  }
}

function parse(s: string): string[] {
  try {
    const v: unknown = JSON.parse(s)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

let snapshot: string[] = []
function get(): string[] {
  const s = raw()
  if (s !== cache) {
    cache = s
    snapshot = parse(s)
  }
  return snapshot
}
const empty: string[] = []

export function markLessonRead(slug: string) {
  const now = get()
  if (now.includes(slug)) return
  try {
    localStorage.setItem(KEY, JSON.stringify([...now, slug].slice(-100)))
  } catch {
    /* storage blocked: nothing to remember */
  }
  listeners.forEach((l) => l())
}

export function useLessonsRead(): string[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    get,
    () => empty,
  )
}
