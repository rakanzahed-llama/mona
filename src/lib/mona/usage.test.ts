import { describe, expect, it } from 'vitest'
import { LIMIT_MESSAGE, allowanceLine, monthStartUtc, questionsLeft } from './usage'

describe('Ask Mona monthly limit', () => {
  it('counts from the 1st of this calendar month (UTC)', () => {
    expect(monthStartUtc(new Date('2026-12-03T15:20:00Z'))).toBe('2026-12-01T00:00:00.000Z')
    expect(monthStartUtc(new Date('2026-12-31T23:59:59Z'))).toBe('2026-12-01T00:00:00.000Z')
    expect(monthStartUtc(new Date('2027-01-01T00:00:00Z'))).toBe('2027-01-01T00:00:00.000Z')
  })

  it('never shows fewer than 0 left', () => {
    expect(questionsLeft(3, 15)).toBe(12)
    expect(questionsLeft(15, 15)).toBe(0)
    expect(questionsLeft(20, 15)).toBe(0)
  })

  it('says how many are left under the input', () => {
    expect(allowanceLine(3, 15, false)).toBe('12 of 15 free questions left this month')
    expect(allowanceLine(0, 50, true)).toBe('50 of 50 questions left this month')
    expect(allowanceLine(15, 15, false)).toBe('No free questions left this month. They start again on the 1st.')
    expect(allowanceLine(50, 50, true)).toBe('No questions left this month. They start again on the 1st.')
  })

  it('explains the limit kindly, with no exclamation marks', () => {
    expect(LIMIT_MESSAGE.per_month).toContain('start again on the 1st')
    for (const m of Object.values(LIMIT_MESSAGE)) expect(m).not.toContain('!')
  })
})
