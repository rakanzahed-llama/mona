import type { Household, IsoDate } from '../finance'

/**
 * The "Sarah" demo household, matching prototype/index.html.
 * Transactions are pinned to November 2026 with "today" = Wednesday 18 Nov,
 * so the week runs Monday 16 Nov to today.
 */
export const SARAH_TODAY: IsoDate = '2026-11-18'

export function sarah(): Household {
  return {
    income: [
      { id: 'sal', name: 'Salary, Riverside Clinic', amount: 2400, owner: 'mine', payDay: 1 },
      { id: 'sup', name: 'Child support', amount: 600, owner: 'former_partner', payDay: 5, isSupport: true },
    ],
    categories: [
      { id: 'rent', name: 'Rent', bucket: 'fixed', monthlyLimit: 900, dueDay: 1, owner: 'mine' },
      { id: 'util', name: 'Utilities', bucket: 'fixed', monthlyLimit: 140, dueDay: 12, owner: 'mine' },
      { id: 'ins', name: 'Insurance', bucket: 'fixed', monthlyLimit: 120, dueDay: 15, owner: 'mine' },
      { id: 'phone', name: 'Phone & subscriptions', bucket: 'fixed', monthlyLimit: 80, dueDay: 20, owner: 'joint', splitPct: 50 },
      { id: 'car', name: 'Car loan payment', bucket: 'fixed', monthlyLimit: 120, dueDay: 8, owner: 'mine' },
      { id: 'card', name: 'Credit card minimum', bucket: 'fixed', monthlyLimit: 40, dueDay: 22, owner: 'mine' },
      { id: 'groc', name: 'Groceries', bucket: 'variable', monthlyLimit: 450, owner: 'mine' },
      { id: 'trans', name: 'Transport', bucket: 'variable', monthlyLimit: 200, owner: 'mine' },
      { id: 'dine', name: 'Dining out', bucket: 'flexible', monthlyLimit: 180, owner: 'mine' },
      { id: 'kids', name: "Kids' activities", bucket: 'flexible', monthlyLimit: 150, owner: 'mine' },
      { id: 'cloth', name: 'Clothing', bucket: 'flexible', monthlyLimit: 120, owner: 'mine' },
      { id: 'care', name: 'Personal care', bucket: 'flexible', monthlyLimit: 100, owner: 'mine' },
      { id: 'other', name: 'Gifts & other', bucket: 'flexible', monthlyLimit: 150, owner: 'mine' },
    ],
    accounts: [
      { id: 'chk', name: 'Everyday checking', type: 'checking', balance: 2200, owner: 'mine' },
      { id: 'ef', name: 'Emergency savings', type: 'savings', balance: 4500, owner: 'mine' },
      { id: 'ira', name: 'Retirement (IRA)', type: 'retirement', balance: 4000, owner: 'mine' },
      { id: 'js', name: 'Joint savings', type: 'savings', balance: 4000, owner: 'joint' },
    ],
    debts: [
      { id: 'cc', name: 'Credit card', balance: 1500, interestRate: 22.9, minimumPayment: 40, owner: 'mine' },
      { id: 'auto', name: 'Car loan', balance: 2000, interestRate: 6.4, minimumPayment: 120, owner: 'mine' },
      { id: 'jcc', name: 'Joint credit card', balance: 1200, interestRate: 19.9, minimumPayment: 35, owner: 'joint' },
    ],
    goals: [
      { id: 'ef', title: 'Safety cushion', isEmergencyFund: true, targetAmount: null, currentAmount: 0, monthlyContribution: 150 },
      { id: 'camp', title: 'Kids summer camp', isEmergencyFund: false, targetAmount: 1200, currentAmount: 300, monthlyContribution: 100 },
    ],
    transactions: [
      // Fixed bills already paid this month
      { id: 't01', categoryId: 'rent', amount: 900, spentOn: '2026-11-01' },
      { id: 't02', categoryId: 'car', amount: 120, spentOn: '2026-11-08' },
      { id: 't03', categoryId: 'util', amount: 140, spentOn: '2026-11-12' },
      { id: 't04', categoryId: 'ins', amount: 120, spentOn: '2026-11-15' },
      // Variable essentials: groceries 284, transport 105 (both within limits)
      { id: 't05', categoryId: 'groc', amount: 92, spentOn: '2026-11-02' },
      { id: 't06', categoryId: 'trans', amount: 60, spentOn: '2026-11-03' },
      { id: 't07', categoryId: 'groc', amount: 104, spentOn: '2026-11-08' },
      { id: 't08', categoryId: 'trans', amount: 45, spentOn: '2026-11-12' },
      { id: 't09', categoryId: 'groc', amount: 88, spentOn: '2026-11-14' },
      // Flexible: 324 this month, 116 since Monday 16 Nov
      { id: 't10', categoryId: 'kids', amount: 85, spentOn: '2026-11-02' },
      { id: 't11', categoryId: 'dine', amount: 34, spentOn: '2026-11-06' },
      { id: 't12', categoryId: 'other', amount: 25, spentOn: '2026-11-09' },
      { id: 't13', categoryId: 'cloth', amount: 64, spentOn: '2026-11-11' },
      { id: 't14', categoryId: 'dine', amount: 48, spentOn: '2026-11-16' },
      { id: 't15', categoryId: 'kids', amount: 30, spentOn: '2026-11-17' },
      { id: 't16', categoryId: 'care', amount: 38, spentOn: '2026-11-17' },
      // Last month: must be ignored
      { id: 't00', categoryId: 'dine', amount: 999, spentOn: '2026-10-31' },
    ],
  }
}
