import { describe, expect, it } from 'vitest'
import { echoForHistory, plausibleToday, skippedToolResults } from './chat'

type B = Parameters<typeof echoForHistory>[0][number]
const b = (x: Record<string, unknown>) => x as unknown as B

describe('chat history', () => {
  it('keeps content as-is when no fallback happened', () => {
    const c = [b({ type: 'thinking', thinking: '', signature: 's' }), b({ type: 'text', text: 'Hi' })]
    expect(echoForHistory(c)).toEqual(c)
  })

  it('drops thinking and tool calls before the last fallback, keeping text and the fallback block', () => {
    const c = [
      b({ type: 'thinking', thinking: '', signature: 's1' }),
      b({ type: 'text', text: 'Partial' }),
      b({ type: 'tool_use', id: 't1', name: 'x', input: {} }),
      b({ type: 'fallback', from: { model: 'a' }, to: { model: 'b' } }),
      b({ type: 'thinking', thinking: '', signature: 's2' }),
      b({ type: 'text', text: 'Rest' }),
    ]
    expect(echoForHistory(c).map((x) => x.type)).toEqual(['text', 'fallback', 'thinking', 'text'])
  })

  it('answers tool calls that will not run', () => {
    expect(skippedToolResults([b({ type: 'tool_use', id: 't9', name: 'x', input: {} }), b({ type: 'text', text: '' })], 'Not run')).toEqual([
      { type: 'tool_result', tool_use_id: 't9', is_error: true, content: 'Not run' },
    ])
  })

  it('accepts her local date within a day of the server', () => {
    const now = new Date('2026-11-29T02:00:00Z')
    expect(plausibleToday('2026-11-28', now)).toBe(true)
    expect(plausibleToday('2026-11-29', now)).toBe(true)
    expect(plausibleToday('2026-11-20', now)).toBe(false)
  })
})
