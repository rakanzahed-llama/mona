import { describe, expect, it } from 'vitest'
import { toRows } from './plaid.server'

const accounts = [
  { account_id: 'a1', name: 'Plaid Checking', mask: '0000' },
  { account_id: 'a2', name: 'Savings', mask: null },
]
const tx = (o: Partial<Parameters<typeof toRows>[0][number]>) => ({
  transaction_id: 't1',
  account_id: 'a1',
  amount: 12.5,
  date: '2026-12-02',
  name: 'UBER 063015 SF**POOL**',
  merchant_name: 'Uber',
  pending: false,
  ...o,
})

describe('Plaid transactions as statement rows', () => {
  it('keeps Plaid’s sign (money out is positive), prefers the merchant name and names the account', () => {
    expect(toRows([tx({})], accounts)).toEqual([{ externalId: 'plaid:t1', description: 'Uber', amount: 12.5, postedOn: '2026-12-02', accountName: 'Plaid Checking ••0000' }])
    const [refund] = toRows([tx({ transaction_id: 't2', amount: -500, merchant_name: null, name: 'Payroll', account_id: 'a2' })], accounts)
    expect(refund).toMatchObject({ amount: -500, description: 'Payroll', accountName: 'Savings' })
  })

  it('leaves out pending transactions until they post', () => {
    expect(toRows([tx({ pending: true }), tx({ transaction_id: 't3' })], accounts).map((r) => r.externalId)).toEqual(['plaid:t3'])
  })

  it('rounds amounts to cents', () => {
    expect(toRows([tx({ amount: 10.004 })], accounts)[0]!.amount).toBe(10)
  })
})
