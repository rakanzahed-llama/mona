/** Line icons from the prototype. */
const PATHS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  budget: 'M4 6h16M4 12h10M4 18h6',
  afford: 'M12 3v18M7 8h7a3 3 0 0 1 0 6H8',
  mona: 'M4 5h16v11H9l-5 4z',
  goals: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zm0-5a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  money: 'M3 7h18v12H3zM3 7l3-3h12l3 3M15 13h3',
  bank: 'M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18',
  checklist: 'M4 6l2 2 4-4M4 14l2 2 4-4M13 7h7M13 15h7',
  plan: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
  documents: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  learn: 'M4 5h7a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-5a2 2 0 0 0-2 2',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
} as const
export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d={PATHS[name]} />
    </svg>
  )
}
