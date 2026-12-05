import { describe, expect, it } from 'vitest'
import { bigSumPlan, emergencyFund, type BigSum, type Household } from './finance'
import { sarah } from './fixtures/sarah'

// Sarah: essentials 2,050, cushion target 6,150 with 4,500 saved (1,650 to go).
// Her debts: credit card 1,500 at 22.9% (minimum 40), car loan 2,000 at 6.4% (minimum 120).
// Joint credit card 1,200 (never planned). Kids summer camp: 300 of 1,200.
const sum = (over: Partial<BigSum> = {}): BigSum => ({
  id: 's1',
  kind: 'settlement',
  amount: 25000,
  receivedOn: '2026-11-18',
  accountId: null,
  extraMonths: 3,
  taxSetAside: null,
  done: [],
  ...over,
})

const amounts = (steps: { key: string; amount: number }[]) => Object.fromEntries(steps.map((s) => [s.key, s.amount]))

describe('a big sum: the plan, safest first', () => {
  it('fills the cushion, pays off her own debts, keeps 3 months ready, then her goals', () => {
    const p = bigSumPlan(sarah(), sum())
    expect(amounts(p.steady)).toEqual({ cushion: 1650, 'debt:cc': 1500, 'debt:auto': 2000, extra: 6150 })
    expect(p.steady.map((s) => s.key)).toEqual(['cushion', 'debt:cc', 'debt:auto', 'extra'])
    expect(amounts(p.grow)).toEqual({ 'goal:camp': 900 })
    expect(p.toDecide).toBe(12800)
    expect(p.freesMonthly).toBe(160)
    expect(p.next?.key).toBe('cushion')
    expect(p.monthsOfEssentials).toBe(12)
    expect(p.pauseUntil).toBe('2026-12-02')
  })

  it('never plans joint debts, and lists them to talk to a lawyer about', () => {
    const p = bigSumPlan(sarah(), sum())
    expect(p.steady.some((s) => s.key === 'debt:jcc')).toBe(false)
    expect(p.jointDebts).toEqual([{ id: 'jcc', name: 'Joint credit card', balance: 1200 }])
  })

  it('keeps tax money first, when she chose an amount', () => {
    const p = bigSumPlan(sarah(), sum({ taxSetAside: 3000 }))
    expect(p.steady[0]).toMatchObject({ key: 'tax', amount: 3000 })
    expect(p.toDecide).toBe(9800)
  })

  it('runs out in order when the sum is small', () => {
    const p = bigSumPlan(sarah(), sum({ amount: 2500 }))
    expect(amounts(p.steady)).toEqual({ cushion: 1650, 'debt:cc': 850 })
    const cc = p.steady.find((s) => s.key === 'debt:cc')!
    expect(cc).toMatchObject({ need: 1500, clears: false, freesMonthly: 0 })
    expect(p.grow).toEqual([])
    expect(p.toDecide).toBe(0)
  })

  it('leaves low-interest debts for an adviser', () => {
    const h: Household = { ...sarah(), debts: sarah().debts.map((d) => (d.id === 'auto' ? { ...d, interestRate: 3.5 } : d)) }
    const p = bigSumPlan(h, sum())
    expect(p.steady.some((s) => s.key === 'debt:auto')).toBe(false)
    expect(p.lowRateDebts).toEqual([{ id: 'auto', name: 'Car loan', balance: 2000, interestRate: 3.5 }])
  })

  it('puts debts with no known rate after known ones', () => {
    const h: Household = { ...sarah(), debts: [...sarah().debts, { id: 'store', name: 'Store card', balance: 300, minimumPayment: 25, owner: 'mine', interestRate: null }] }
    expect(bigSumPlan(h, sum()).steady.map((s) => s.key)).toEqual(['cushion', 'debt:cc', 'debt:auto', 'debt:store', 'extra'])
  })

  it('skips the cushion when it is already full, and extra months when she chose none', () => {
    const h: Household = { ...sarah(), accounts: sarah().accounts.map((a) => (a.id === 'ef' ? { ...a, balance: 7000 } : a)) }
    const p = bigSumPlan(h, sum({ extraMonths: 0 }))
    expect(p.steady.map((s) => s.key)).toEqual(['debt:cc', 'debt:auto'])
  })
})

describe('a big sum kept in a savings account marked Mine', () => {
  // She added it as a new savings account: it already counts toward the cushion.
  const withSaving = (balance: number): Household => ({ ...sarah(), accounts: [...sarah().accounts, { id: 'settle', name: 'Settlement', type: 'savings', balance, owner: 'mine' }] })

  it('does not count the sum toward the cushion twice', () => {
    const h = withSaving(25000)
    expect(emergencyFund(h).reached).toBe(true)
    const p = bigSumPlan(h, sum({ accountId: 'settle' }))
    expect(p.keptInCushion).toBe(true)
    expect(amounts(p.steady).cushion).toBe(1650)
    expect(p.toDecide).toBe(12800)
  })

  it('after she pays the credit card from it, the plan still adds up', () => {
    // Done: cushion (stays in the account), credit card paid (balance 0, account down 1,500).
    const h: Household = {
      ...withSaving(23500),
      debts: sarah().debts.map((d) => (d.id === 'cc' ? { ...d, balance: 0, minimumPayment: 0 } : d)),
    }
    const p = bigSumPlan(
      h,
      sum({
        accountId: 'settle',
        done: [
          { key: 'cushion', amount: 1650, on: '2026-11-20' },
          { key: 'debt:cc', amount: 1500, on: '2026-11-21' },
        ],
      }),
    )
    expect(p.used).toBe(3150)
    expect(p.notUsed).toBe(21850)
    expect(p.steady.map((s) => [s.key, s.amount, s.done])).toEqual([
      ['cushion', 1650, true],
      ['debt:cc', 1500, true],
      ['debt:auto', 2000, false],
      ['extra', 6150, false],
    ])
    expect(p.next?.key).toBe('debt:auto')
    expect(p.toDecide).toBe(12800)
  })
})

describe('a big sum: steps she has done', () => {
  it('keep the amount she recorded, and the rest use what is left', () => {
    // Not in What's mine: the cushion step moved 1,000 to her savings (4,500 to 5,500).
    const h: Household = { ...sarah(), accounts: sarah().accounts.map((a) => (a.id === 'ef' ? { ...a, balance: 5500 } : a)) }
    const p = bigSumPlan(h, sum({ amount: 5000, done: [{ key: 'cushion', amount: 1000, on: '2026-11-20' }] }))
    expect(p.steady[0]).toMatchObject({ key: 'cushion', amount: 1000, done: true, doneOn: '2026-11-20' })
    expect(amounts(p.steady)).toEqual({ cushion: 1000, 'debt:cc': 1500, 'debt:auto': 2000, extra: 500 })
    expect(p.toDecide).toBe(0)
  })

  it('a finished goal stays in the plan as done', () => {
    const h: Household = { ...sarah(), goals: sarah().goals.map((g) => (g.id === 'camp' ? { ...g, currentAmount: 1200 } : g)) }
    const p = bigSumPlan(h, sum({ done: [{ key: 'goal:camp', amount: 900, on: '2026-11-25' }] }))
    expect(p.grow).toEqual([expect.objectContaining({ key: 'goal:camp', amount: 900, done: true })])
  })

  it('has no next step once everything is done or the money is used', () => {
    const p = bigSumPlan(sarah(), sum({ amount: 1000, done: [{ key: 'cushion', amount: 1000, on: '2026-11-20' }] }))
    expect(p.next).toBeNull()
    expect(p.toDecide).toBe(0)
  })
})
