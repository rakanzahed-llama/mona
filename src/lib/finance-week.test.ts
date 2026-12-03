import { describe, expect, it } from 'vitest'
import { checkinWeekStart, weekCheckin, type Household } from './finance'
import { sarah } from './fixtures/sarah'

// Sarah's weekly flexible budget is 161.54 and her flexible allowance 700 (acceptance numbers).
const h = (tx: Household['transactions']): Household => ({ ...sarah(), transactions: tx })
const THURSDAY = '2026-12-03'
const SUNDAY = '2026-12-06'

describe('which week the check-in looks at', () => {
  it('on Sunday, this week; on any other day, last week', () => {
    expect(checkinWeekStart(SUNDAY)).toBe('2026-11-30')
    expect(checkinWeekStart(THURSDAY)).toBe('2026-11-23')
    expect(checkinWeekStart('2026-11-30')).toBe('2026-11-23') // Monday
    expect(checkinWeekStart('2026-11-29')).toBe('2026-11-23') // the Sunday before
  })
})

describe('Sunday check-in: last week’s spending, budget and leftover', () => {
  it('works out what was left of the week', () => {
    const w = weekCheckin(
      h([
        { id: 'a', categoryId: 'dine', amount: 60, spentOn: '2026-11-24' },
        { id: 'b', categoryId: 'rent', amount: 900, spentOn: '2026-11-25' }, // a bill: not flexible
        { id: 'c', categoryId: 'dine', amount: 30, spentOn: '2026-12-01' }, // this week: not counted
      ]),
      THURSDAY,
      '2026-11-01',
    )
    expect(w).toEqual({ weekStart: '2026-11-23', weekEnd: '2026-11-29', budget: 161.54, spent: 60, overBy: 0, leftover: 101.54 })
  })

  it('on Sunday, counts this week up to today', () => {
    const w = weekCheckin(
      h([
        { id: 'a', categoryId: 'dine', amount: 40, spentOn: '2026-11-30' },
        { id: 'b', categoryId: 'care', amount: 20, spentOn: SUNDAY },
      ]),
      SUNDAY,
      '2026-11-01',
    )
    expect(w).toMatchObject({ weekStart: '2026-11-30', weekEnd: SUNDAY, spent: 60, leftover: 101.54 })
  })

  it('a week that ran over has no leftover, and says by how much', () => {
    const w = weekCheckin(h([{ id: 'a', categoryId: 'cloth', amount: 200, spentOn: '2026-11-25' }]), THURSDAY, '2026-11-01')
    expect(w).toMatchObject({ spent: 200, overBy: 38.46, leftover: 0 })
  })

  it('counts variable overspill (groceries past their 450 limit)', () => {
    const w = weekCheckin(
      h([
        { id: 'a', categoryId: 'groc', amount: 450, spentOn: '2026-11-03' },
        { id: 'b', categoryId: 'groc', amount: 30, spentOn: '2026-11-24' },
      ]),
      THURSDAY,
      '2026-11-01',
    )
    expect(w).toMatchObject({ spent: 30, leftover: 131.54 })
  })

  it('never offers more than is left of the month’s flexible money', () => {
    // 650 of November's 700 went early in the month; last week was quiet.
    const w = weekCheckin(h([{ id: 'a', categoryId: 'dine', amount: 650, spentOn: '2026-11-05' }]), THURSDAY, '2026-11-01')
    expect(w).toMatchObject({ spent: 0, leftover: 50 })
  })

  it('nothing to check in on for a week that started before she began', () => {
    expect(weekCheckin(h([]), THURSDAY, '2026-11-25')).toBeNull()
    expect(weekCheckin(h([]), THURSDAY, '2026-11-23')).toMatchObject({ leftover: 161.54 })
  })

  it('no leftover when the plan is short', () => {
    const short = h([])
    short.income = short.income.map((i) => ({ ...i, amount: i.amount / 2 }))
    expect(weekCheckin(short, THURSDAY, '2026-11-01')).toMatchObject({ budget: 0, spent: 0, overBy: 0, leftover: 0 })
  })
})
