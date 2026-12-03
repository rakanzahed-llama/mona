/** Line icons from the "Morning light" mockups (docs/design/screens). */
const PATHS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  month: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  afford: 'M12 3v18M7 8h7a3 3 0 0 1 0 6H8',
  mona: 'M4 5h16v11H9l-5 4z',
  goals: 'M12 20a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm0-4.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  payments: 'M3 10l9-6 9 6M5 10v8M19 10v8M9 10v8M15 10v8M3 20h18',
  mine: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  support: 'M4 6h16v12H4zM4 7l8 6 8-6',
  shared: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 1 0 0-5M17 15c2 0 4 1.5 4 4',
  plan: 'M4 19h16M6 15l4-4 3 3 5-6',
  documents: 'M7 3h7l5 5v13H7zM14 3v5h5',
  path: 'M5 21V4h11l-2 4 2 4H5',
  learn: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5',
  credit: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  safety: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z',
  plus: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  chevron: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3z',
  check: 'M5 12.5l4.5 4.5L19 7',
  plusSign: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
} as const
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20, strokeWidth = 1.8 }: { name: IconName; size?: number; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 2.4 : strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d={PATHS[name]} />
    </svg>
  )
}
