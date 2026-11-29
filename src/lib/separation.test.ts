/**
 * Support payment record, deposit matching, shared child costs and arrangements.
 * Written before the UI, as CLAUDE.md asks: these numbers may end up in front of a lawyer.
 */
import { describe, expect, it } from 'vitest'
import {
  arrangementChecks,
  childCostLedger,
  matchSupportDeposits,
  supportStatusFor,
  supportSummary,
  type Arrangement,
  type Deposit,
  type SupportRecord,
  type SupportSource,
} from './finance'
import { SARAH_TODAY, sarah } from './fixtures/sarah'

// Child support of 600 due on the 5th, expected since August 2026. Today is Wed 18 Nov 2026.
const SUPPORT: SupportSource = { id: 'sup', name: 'Child support', amount: 600, payDay: 5, since: '2026-08-14' }
const rec = (month: string, status: SupportRecord['status'], amount: number | null, receivedOn: string | null = null, expectedAmount: number | null = null): SupportRecord => ({
  incomeSourceId: 'sup',
  month,
  status,
  amount,
  receivedOn,
  expectedAmount,
})

describe('support payment record and arrears', () => {
  it('lists one expected payment a month, from the first month to this one', () => {
    const s = supportSummary(SUPPORT, [], SARAH_TODAY)
    expect(s.entries.map((e) => [e.month, e.dueDate])).toEqual([
      ['2026-08-01', '2026-08-05'],
      ['2026-09-01', '2026-09-05'],
      ['2026-10-01', '2026-10-05'],
      ['2026-11-01', '2026-11-05'],
    ])
    expect(s.entries.every((e) => e.expected === 600)).toBe(true)
  })

  it('counts partial and missed payments as arrears', () => {
    const s = supportSummary(SUPPORT, [rec('2026-08-01', 'received', 600, '2026-08-05'), rec('2026-09-01', 'partial', 350, '2026-09-06'), rec('2026-10-01', 'missed', null), rec('2026-11-01', 'late', 600, '2026-11-12')], SARAH_TODAY)
    expect(s.expectedRecorded).toBe(2400)
    expect(s.received).toBe(1550)
    expect(s.arrears).toBe(850)
    expect(s.entries.map((e) => e.difference)).toEqual([0, 250, 600, 0])
    expect(s.unmarked).toBe(0)
  })

  it('a late payment in full is not arrears', () => {
    expect(supportSummary(SUPPORT, [rec('2026-11-01', 'late', 600, '2026-11-15')], SARAH_TODAY).arrears).toBe(0)
  })

  it('a catch-up payment reduces arrears, but never below 0', () => {
    const records = [rec('2026-08-01', 'missed', null), rec('2026-09-01', 'received', 1200, '2026-09-05')]
    expect(supportSummary(SUPPORT, records, SARAH_TODAY).arrears).toBe(0)
    const over = [rec('2026-08-01', 'received', 900, '2026-08-05')]
    expect(supportSummary(SUPPORT, over, SARAH_TODAY).arrears).toBe(0)
  })

  it('months she hasn’t recorded are listed apart and not counted as arrears', () => {
    const s = supportSummary(SUPPORT, [rec('2026-08-01', 'received', 600, '2026-08-05')], SARAH_TODAY)
    expect(s.entries.map((e) => e.status)).toEqual(['received', 'unmarked', 'unmarked', 'unmarked'])
    expect(s.unmarked).toBe(3)
    expect(s.unmarkedAmount).toBe(1800)
    expect(s.arrears).toBe(0)
  })

  it('this month is "due" until its due date passes', () => {
    const late = { ...SUPPORT, payDay: 25 }
    const s = supportSummary(late, [], SARAH_TODAY)
    expect(s.entries.at(-1)).toMatchObject({ month: '2026-11-01', dueDate: '2026-11-25', status: 'due' })
    expect(s.unmarked).toBe(3)
  })

  it('keeps the amount expected at the time, even after the support amount changes', () => {
    const raised = { ...SUPPORT, amount: 700 }
    const s = supportSummary(raised, [rec('2026-08-01', 'partial', 500, '2026-08-05', 600)], SARAH_TODAY)
    expect(s.entries[0]).toMatchObject({ expected: 600, received: 500, difference: 100 })
    expect(s.arrears).toBe(100)
    expect(s.entries[1]?.expected).toBe(700)
  })

  it('works across a year end and in cents', () => {
    const s = supportSummary({ ...SUPPORT, amount: 333.33, since: '2025-12-01' }, [rec('2025-12-01', 'partial', 0.1), rec('2026-01-01', 'partial', 0.2)], '2026-01-20')
    expect(s.entries.map((e) => e.month)).toEqual(['2025-12-01', '2026-01-01'])
    expect(s.arrears).toBe(666.36)
  })

  it('a start date in the future shows just this month', () => {
    expect(supportSummary({ ...SUPPORT, since: '2027-03-01' }, [], SARAH_TODAY).entries.map((e) => e.month)).toEqual(['2026-11-01'])
  })

  it('works out the status from what arrived and when', () => {
    expect(supportStatusFor(600, 600, '2026-11-05', '2026-11-05')).toBe('received')
    expect(supportStatusFor(600, 600, '2026-11-08', '2026-11-05')).toBe('received')
    expect(supportStatusFor(600, 600, '2026-11-09', '2026-11-05')).toBe('late')
    expect(supportStatusFor(600, 599.99, '2026-11-05', '2026-11-05')).toBe('partial')
    expect(supportStatusFor(600, 0, null, '2026-11-05')).toBe('missed')
    expect(supportStatusFor(600, 650, '2026-11-01', '2026-11-05')).toBe('received')
  })
})

describe('matching bank deposits to support', () => {
  const dep = (id: string, amount: number, postedOn: string): Deposit => ({ id, amount, postedOn })

  it('suggests a deposit within 10% of the amount, near the due date', () => {
    const m = matchSupportDeposits([SUPPORT], [], [dep('a', 600, '2026-11-06')], SARAH_TODAY)
    expect(m).toEqual([{ depositId: 'a', incomeSourceId: 'sup', month: '2026-11-01', dueDate: '2026-11-05', expected: 600, amount: 600, postedOn: '2026-11-06', daysFromDue: 1, status: 'received' }])
  })

  it('accepts exactly 10% either way, and nothing further', () => {
    const ok = matchSupportDeposits([SUPPORT], [], [dep('lo', 540, '2026-11-05')], SARAH_TODAY)
    expect(ok[0]).toMatchObject({ depositId: 'lo', status: 'partial' })
    expect(matchSupportDeposits([SUPPORT], [], [dep('hi', 660, '2026-11-05')], SARAH_TODAY)[0]).toMatchObject({ status: 'received' })
    expect(matchSupportDeposits([SUPPORT], [], [dep('x', 539.99, '2026-11-05'), dep('y', 660.01, '2026-11-05')], SARAH_TODAY)).toEqual([])
  })

  it('only within a week of the due date', () => {
    expect(matchSupportDeposits([SUPPORT], [], [dep('a', 600, '2026-11-12')], SARAH_TODAY)[0]).toMatchObject({ daysFromDue: 7, status: 'late' })
    expect(matchSupportDeposits([SUPPORT], [], [dep('b', 600, '2026-11-13')], SARAH_TODAY)).toEqual([])
    expect(matchSupportDeposits([SUPPORT], [], [dep('c', 600, '2026-10-29')], SARAH_TODAY)[0]).toMatchObject({ month: '2026-11-01', daysFromDue: -7 })
  })

  it('finds earlier months that are still unrecorded', () => {
    const m = matchSupportDeposits([SUPPORT], [rec('2026-11-01', 'received', 600, '2026-11-05')], [dep('oct', 600, '2026-10-07')], SARAH_TODAY)
    expect(m).toMatchObject([{ depositId: 'oct', month: '2026-10-01' }])
  })

  it('never suggests a month she has already recorded', () => {
    expect(matchSupportDeposits([SUPPORT], [rec('2026-11-01', 'missed', null)], [dep('a', 600, '2026-11-05')], SARAH_TODAY)).toEqual([])
  })

  it('uses each deposit and each month once, closest amount first', () => {
    const m = matchSupportDeposits([SUPPORT], [], [dep('far', 570, '2026-11-05'), dep('close', 600, '2026-11-08'), dep('also', 610, '2026-11-04')], SARAH_TODAY)
    expect(m.filter((x) => x.month === '2026-11-01').map((x) => x.depositId)).toEqual(['close'])
  })

  it('does not match future deposits or money going out', () => {
    expect(matchSupportDeposits([SUPPORT], [], [dep('f', 600, '2026-11-20'), dep('o', -600, '2026-11-05')], SARAH_TODAY)).toEqual([])
  })

  it('a deposit late in the month can be next month’s early payment', () => {
    const early = { ...SUPPORT, payDay: 1 }
    const m = matchSupportDeposits([early], [rec('2026-11-01', 'received', 600, '2026-11-01')], [dep('dec', 600, '2026-11-28')], '2026-11-29')
    expect(m).toMatchObject([{ month: '2026-12-01', daysFromDue: -3 }])
  })

  it('with two support sources, each deposit goes to the closer amount', () => {
    const spousal: SupportSource = { id: 'sp', name: 'Spousal support', amount: 400, payDay: 5, since: '2026-11-01' }
    const m = matchSupportDeposits([SUPPORT, spousal], [], [dep('a', 420, '2026-11-05'), dep('b', 590, '2026-11-05')], SARAH_TODAY)
    expect(Object.fromEntries(m.filter((x) => x.month === '2026-11-01').map((x) => [x.incomeSourceId, x.depositId]))).toEqual({ sup: 'b', sp: 'a' })
  })
})

describe('shared child costs: running balance', () => {
  const cost = (id: string, date: string, amount: number, paidBy: 'me' | 'former_partner', herSharePct = 50, extra: { settled?: boolean; kind?: 'cost' | 'repayment' } = {}) => ({
    id,
    date,
    amount,
    paidBy,
    herSharePct,
    settled: extra.settled ?? false,
    kind: extra.kind ?? ('cost' as const),
  })

  it('keeps a running "owed to you / you owe" balance in date order', () => {
    const l = childCostLedger([cost('b', '2026-11-10', 40, 'former_partner'), cost('a', '2026-11-02', 85, 'me'), cost('c', '2026-11-12', 200, 'former_partner', 60)])
    expect(l.entries.map((e) => [e.item.id, e.change, e.running])).toEqual([
      ['a', 42.5, 42.5],
      ['b', -20, 22.5],
      ['c', -120, -97.5],
    ])
    expect(l).toMatchObject({ net: -97.5, owedToHer: 0, sheOwes: 97.5 })
  })

  it('a repayment from her former partner reduces what he owes', () => {
    const l = childCostLedger([cost('a', '2026-11-02', 300, 'me'), cost('r', '2026-11-09', 100, 'former_partner', 50, { kind: 'repayment' })])
    expect(l.entries.map((e) => e.running)).toEqual([150, 50])
    expect(l).toMatchObject({ net: 50, owedToHer: 50, sheOwes: 0 })
  })

  it('a repayment from her reduces what she owes', () => {
    const l = childCostLedger([cost('a', '2026-11-02', 100, 'former_partner'), cost('r', '2026-11-03', 50, 'me', 50, { kind: 'repayment' })])
    expect(l.net).toBe(0)
  })

  it('settled costs and her own share never count', () => {
    const l = childCostLedger([cost('a', '2026-11-02', 85, 'me', 50, { settled: true }), cost('b', '2026-11-03', 60, 'me', 100), cost('c', '2026-11-04', 60, 'former_partner', 0)])
    expect(l.entries.map((e) => e.change)).toEqual([0, 0, 0])
    expect(l.net).toBe(0)
  })

  it('splits in whole cents', () => {
    expect(childCostLedger([cost('a', '2026-11-02', 10, 'me', 33)]).net).toBe(6.7)
  })
})

describe('arrangements', () => {
  // Sarah's joint "Phone & subscriptions" bill is due on the 20th; her joint card is a debt.
  const h = sarah()
  const arr = (over: Partial<Arrangement>): Arrangement => ({ id: 'x', title: 'Phone plan', payer: 'former_partner', herSharePct: 0, categoryId: 'phone', debtId: null, startDate: '2026-09-01', ...over })

  it('a bill her former partner pays is "due" until its due date, then flagged', () => {
    expect(arrangementChecks(h, [arr({})], [], SARAH_TODAY)[0]).toMatchObject({ state: 'due', dueDate: '2026-11-20', amount: 80, herPart: 0, linkedName: 'Phone & subscriptions' })
    expect(arrangementChecks(h, [arr({})], [], '2026-11-21')[0]?.state).toBe('missing')
  })

  it('spending in the linked bill this month counts as paid', () => {
    const paid = { ...h, transactions: [...h.transactions, { id: 'p', categoryId: 'phone', amount: 80, spentOn: '2026-11-20' }] }
    expect(arrangementChecks(paid, [arr({})], [], '2026-11-21')[0]?.state).toBe('paid')
    const lastMonth = { ...h, transactions: [...h.transactions, { id: 'p', categoryId: 'phone', amount: 80, spentOn: '2026-10-20' }] }
    expect(arrangementChecks(lastMonth, [arr({})], [], '2026-11-21')[0]?.state).toBe('missing')
  })

  it('her "paid this month" mark counts, for this month only', () => {
    expect(arrangementChecks(h, [arr({})], [{ arrangementId: 'x', month: '2026-11-01' }], '2026-11-21')[0]?.state).toBe('paid')
    expect(arrangementChecks(h, [arr({})], [{ arrangementId: 'x', month: '2026-10-01' }], '2026-11-21')[0]?.state).toBe('missing')
  })

  it('a debt without a due day is flagged until a payment is marked', () => {
    const debt = arr({ title: 'Joint card minimum', categoryId: null, debtId: 'jcard' })
    const withDebt = { ...h, debts: [...h.debts, { id: 'jcard', name: 'Joint card', balance: 1200, minimumPayment: 35, owner: 'joint' as const }] }
    expect(arrangementChecks(withDebt, [debt], [], SARAH_TODAY)[0]).toMatchObject({ state: 'missing', amount: 35, dueDate: null })
  })

  it('nothing to flag when she pays, or for a split, or before it starts', () => {
    const checks = arrangementChecks(h, [arr({ id: 'me', payer: 'me' }), arr({ id: 'split', payer: 'split', herSharePct: 50 }), arr({ id: 'later', startDate: '2026-12-01' }), arr({ id: 'plain', categoryId: null })], [], '2026-11-25')
    expect(checks.map((c) => [c.id, c.state, c.herPart])).toEqual([
      ['me', 'none', 80],
      ['split', 'none', 40],
      ['later', 'not_started', 0],
      ['plain', 'none', null],
    ])
  })
})
