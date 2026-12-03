import { describe, expect, it } from 'vitest'
import {
  addDays,
  daysToReach,
  getThereSooner,
  goalMilestones,
  goalOutlook,
  goalStreak,
  monthlyToWeekly,
  monthsBetween,
  monthsCovered,
  readyBy,
  recentWeeks,
  suggestedWeekly,
  typicalLeftover,
  weeklyToMonthly,
  type Household,
} from './finance'
import { sarah } from './fixtures/sarah'

const TODAY = '2026-12-03' // a Thursday

describe('dates for goals', () => {
  it('adds days and counts calendar months', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(monthsBetween('2026-12-03', '2027-09-01')).toBe(9)
    expect(monthsBetween('2027-09-01', '2027-04-30')).toBe(-5)
  })

  it('turns weekly plans into monthly ones and back', () => {
    expect(weeklyToMonthly(25)).toBe(108.33)
    expect(monthlyToWeekly(108.33)).toBe(25)
    expect(monthlyToWeekly(100)).toBe(23.08)
  })
})

describe('ready by', () => {
  it('is today when already there, and unknown with nothing going in', () => {
    expect(daysToReach(0, 0)).toBe(0)
    expect(readyBy(0, 0, TODAY)).toBe(TODAY)
    expect(daysToReach(500, 0)).toBeNull()
    expect(readyBy(500, 0, TODAY)).toBeNull()
  })

  it('counts average-length months', () => {
    // $900 left at $100 a month: 9 months, so early September.
    expect(daysToReach(900, 100)).toBe(274)
    expect(readyBy(900, 100, TODAY)).toBe('2027-09-03')
    // $100 at $25 a week: about 4 weeks.
    expect(daysToReach(100, weeklyToMonthly(25))).toBe(29)
  })
})

describe('milestones', () => {
  it('first $100, a quarter, halfway and done', () => {
    expect(goalMilestones(300, 1200)).toEqual([
      { key: 'first_100', amount: 100, reached: true },
      { key: 'quarter', amount: 300, reached: true },
      { key: 'half', amount: 600, reached: false },
      { key: 'done', amount: 1200, reached: false },
    ])
  })

  it('leaves out the first $100 on small goals', () => {
    expect(goalMilestones(0, 400).map((m) => m.key)).toEqual(['quarter', 'half', 'done'])
    expect(goalMilestones(0, 401).map((m) => m.key)).toEqual(['first_100', 'quarter', 'half', 'done'])
  })

  it('works in cents', () => {
    expect(goalMilestones(0, 1000.1).map((m) => m.amount)).toEqual([100, 250.03, 500.05, 1000.1])
    expect(goalMilestones(250.03, 1000.1)[1]!.reached).toBe(true)
    expect(goalMilestones(250.02, 1000.1)[1]!.reached).toBe(false)
  })

  it('has none without a target', () => {
    expect(goalMilestones(50, 0)).toEqual([])
  })
})

describe('goal outlook', () => {
  it('the summer camp goal from the mockup', () => {
    const o = goalOutlook({ current: 300, target: 1200, monthly: 100, sundayLeftovers: false }, 40, TODAY)
    expect(o.remaining).toBe(900)
    expect(o.progress).toBe(0.25)
    expect(o.perMonth).toBe(100)
    expect(o.readyBy).toBe('2027-09-03')
    expect(o.next).toEqual({ key: 'half', amount: 600, reached: false })
    expect(o.nextBy).toBe(addDays(TODAY, 92))
  })

  it('adds typical leftovers when she chose them', () => {
    const o = goalOutlook({ current: 0, target: 600, monthly: 0, sundayLeftovers: true }, 30, TODAY)
    expect(o.perMonth).toBe(130)
    expect(o.next?.key).toBe('first_100')
    expect(o.nextBy).toBe(addDays(TODAY, 24))
  })

  it('is reached at the target', () => {
    const o = goalOutlook({ current: 600, target: 600, monthly: 50, sundayLeftovers: false }, 0, TODAY)
    expect(o.reached).toBe(true)
    expect(o.next).toBeNull()
    expect(o.readyBy).toBe(TODAY)
  })
})

describe('get there sooner', () => {
  const camp = { current: 300, target: 1200, monthly: 100, sundayLeftovers: false }

  it('offers Sunday leftovers and $10 more a month, each with a ready-by date', () => {
    const ideas = getThereSooner(camp, 40, TODAY)
    expect(ideas.map((i) => i.key)).toEqual(['leftovers', 'plus_10'])
    const [left, ten] = ideas
    expect(left!.perMonth).toBe(273.33)
    expect(left!.readyBy).toBe(readyBy(900, 273.33, TODAY))
    expect(left!.monthsSooner).toBe(6)
    expect(ten!.perMonth).toBe(110)
    expect(ten!.monthsSooner).toBe(monthsBetween(readyBy(900, 110, TODAY)!, '2027-09-03'))
  })

  it('skips leftovers when there are none or she already adds them', () => {
    expect(getThereSooner(camp, 0, TODAY).map((i) => i.key)).toEqual(['plus_10'])
    expect(getThereSooner({ ...camp, sundayLeftovers: true }, 40, TODAY).map((i) => i.key)).toEqual(['plus_10'])
  })

  it('has no "sooner" without a plan to compare with', () => {
    const [ten] = getThereSooner({ ...camp, monthly: 0 }, 0, TODAY)
    expect(ten!.readyBy).not.toBeNull()
    expect(ten!.monthsSooner).toBeNull()
  })

  it('has no ideas once the goal is reached', () => {
    expect(getThereSooner({ ...camp, current: 1200 }, 40, TODAY)).toEqual([])
  })
})

describe('recent weeks and Sunday leftovers', () => {
  // Sarah's weekly flexible budget is 161.54 (acceptance numbers).
  const h = (tx: Household['transactions']): Household => ({ ...sarah(), transactions: tx })

  it('works out what was left of each finished week, newest first', () => {
    const weeks = recentWeeks(
      h([
        { id: 'a', categoryId: 'dine', amount: 60, spentOn: '2026-11-24' }, // week of 23 Nov
        { id: 'b', categoryId: 'cloth', amount: 200, spentOn: '2026-11-17' }, // week of 16 Nov, over
        { id: 'c', categoryId: 'dine', amount: 30, spentOn: '2026-12-01' }, // this week: not counted
      ]),
      TODAY,
      '2026-11-01',
    )
    expect(weeks).toEqual([
      { weekStart: '2026-11-23', spent: 60, leftover: 101.54 },
      { weekStart: '2026-11-16', spent: 200, leftover: 0 },
      { weekStart: '2026-11-09', spent: 0, leftover: 161.54 },
      { weekStart: '2026-11-02', spent: 0, leftover: 161.54 },
    ])
    expect(typicalLeftover(weeks)).toBe(106.15)
  })

  it('counts variable overspill within its own month', () => {
    // Groceries limit 450. A week that runs from November into December.
    const weeks = recentWeeks(
      h([
        { id: 'a', categoryId: 'groc', amount: 450, spentOn: '2026-11-03' },
        { id: 'b', categoryId: 'groc', amount: 50, spentOn: '2026-11-25' }, // spills 50
        { id: 'c', categoryId: 'groc', amount: 20, spentOn: '2026-11-30' }, // spills 20
        { id: 'd', categoryId: 'groc', amount: 40, spentOn: '2026-12-02' }, // December starts again from 0
      ]),
      '2026-12-10',
      '2026-11-01',
      2,
    )
    expect(weeks.map((w) => [w.weekStart, w.spent])).toEqual([
      ['2026-11-30', 20],
      ['2026-11-23', 50],
    ])
  })

  it('leaves out weeks before she started', () => {
    expect(recentWeeks(h([]), TODAY, '2026-11-20').map((w) => w.weekStart)).toEqual(['2026-11-23'])
    expect(recentWeeks(h([]), TODAY, '2026-12-01')).toEqual([])
    expect(typicalLeftover([])).toBe(0)
  })
})

describe('streak', () => {
  const on = (...dates: string[]) => dates.map((date) => ({ date }))

  it('counts weeks in a row with something added', () => {
    expect(goalStreak(on('2026-12-01', '2026-11-24', '2026-11-20', '2026-11-12'), TODAY)).toEqual({ weeks: 4, thisWeek: true })
  })

  it('keeps last week’s streak until this week is over', () => {
    expect(goalStreak(on('2026-11-29', '2026-11-22'), TODAY)).toEqual({ weeks: 2, thisWeek: false })
  })

  it('breaks after a whole empty week', () => {
    expect(goalStreak(on('2026-11-15', '2026-11-08'), TODAY)).toEqual({ weeks: 0, thisWeek: false })
    expect(goalStreak(on('2026-12-02', '2026-11-15'), TODAY)).toEqual({ weeks: 1, thisWeek: true })
  })

  it('ignores future dates and counts each week once', () => {
    expect(goalStreak(on('2026-12-10', '2026-12-01', '2026-12-02'), TODAY)).toEqual({ weeks: 1, thisWeek: true })
    expect(goalStreak([], TODAY)).toEqual({ weeks: 0, thisWeek: false })
  })
})

describe('new goal suggestions and the cushion', () => {
  it('suggests about six months, rounded up to $5', () => {
    expect(suggestedWeekly(600)).toBe(25)
    expect(suggestedWeekly(50)).toBe(5)
    expect(suggestedWeekly(0)).toBe(5)
    expect(suggestedWeekly(5000)).toBe(195)
    // Never more than half her weekly spending money (Sarah: 161.54 a week).
    expect(suggestedWeekly(5000, 161.54)).toBe(80)
    expect(suggestedWeekly(600, 161.54)).toBe(25)
    expect(suggestedWeekly(600, 6)).toBe(5)
  })

  it('counts whole months of essentials covered', () => {
    expect(monthsCovered(4500, 2050)).toBe(2)
    expect(monthsCovered(6150, 2050)).toBe(3)
    expect(monthsCovered(6149.99, 2050)).toBe(2)
    expect(monthsCovered(100, 0)).toBe(0)
  })
})
