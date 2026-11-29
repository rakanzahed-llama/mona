/**
 * Copy for the Action checklist and Learn pages, from the prototype.
 * To be reviewed by a family lawyer and a financial counsellor before launch.
 */

export interface ChecklistPhase {
  key: string
  title: string
  sub: string
  tasks: { key: string; text: string }[]
}

const phase = (key: string, title: string, sub: string, tasks: string[]): ChecklistPhase => ({
  key,
  title,
  sub,
  tasks: tasks.map((text, i) => ({ key: `${key}${i + 1}`, text })),
})

/** 22 tasks in 4 phases. Task keys (u1...p5) are what checklist_progress stores. */
export const CHECKLIST: ChecklistPhase[] = [
  phase('u', 'Understand', 'Get a clear picture of where things stand.', [
    'List every account in your name and any joint ones',
    'Find your last 3 months of bank statements',
    'Write down every bill and its due date',
    'Check your credit report (free from each bureau)',
    'Work out your monthly take-home income',
    'Note any money owed to you or by you',
  ]),
  phase('t', 'Untangle', 'Separate what is yours from what is shared.', [
    'Open a bank account in your name only',
    'Move your pay to your own account',
    'Change passwords and PINs on shared logins',
    'Ask lenders about removing your name from joint debts',
    'Agree in writing who pays which joint bills for now',
    'Redirect mail and statements to your address',
  ]),
  phase('s', 'Stability', 'Build a plan you can live on.', [
    'Set a monthly budget in Mona',
    'Automate essential bills from your own account',
    'Start an emergency fund, even $25 a month',
    'Set up a record of support payments received',
    'Make a plan for any debts with high interest',
  ]),
  phase('p', 'Protect', 'Look after future you and your children.', [
    'Update beneficiaries on retirement and insurance',
    'Review or write your will',
    'Check your health, life and home insurance',
    'Freeze your credit if you are worried about misuse',
    'Book a session with a financial counselor or legal aid',
  ]),
]

export const CHECKLIST_KEYS = new Set(CHECKLIST.flatMap((p) => p.tasks.map((t) => t.key)))

/** A gentle pointer based on how involved she was in household money before. */
export function checklistTip(involvement: string | null): string | null {
  if (involvement === 'partner' || involvement === 'new') return 'Since money was mostly handled by someone else, start with Understand. It makes everything after it easier.'
  if (involvement === 'me') return 'You know your numbers well. Untangle is likely where the work is.'
  return null
}

export interface Lesson {
  title: string
  body: string
  minutes: number
}

/** 18 lessons in 4 groups. */
export const LESSONS: { group: string; lessons: Lesson[] }[] = [
  {
    group: 'Budgeting on one income',
    lessons: [
      { title: 'Your first solo budget', body: 'Start with take-home pay, subtract essentials and savings, and what is left is yours to choose. That single number does more than any spreadsheet.', minutes: 4 },
      { title: 'Fixed versus variable costs', body: 'Fixed costs stay the same each month; variable ones move. Knowing which is which shows you where you have room to adjust.', minutes: 3 },
      { title: 'Why savings come before spending', body: 'Moving savings out on payday means you never have to find money left over at the end of the month.', minutes: 3 },
      { title: 'The weekly budget trick', body: 'Dividing flexible money into weeks makes it easier to feel how much is left and harder to overspend early in the month.', minutes: 3 },
      { title: 'When income is irregular', body: 'Plan around your lowest normal month and treat anything extra as a bonus for savings or debt.', minutes: 4 },
    ],
  },
  {
    group: 'Joint money',
    lessons: [
      { title: 'Mine, joint and theirs', body: 'Tag every account and debt by who legally owns it. Your own net position should include only what is yours.', minutes: 4 },
      { title: 'Handling joint debt', body: 'Both names on a debt usually means both people can be asked to pay it. Contact the lender early to ask about options.', minutes: 5 },
      { title: 'Joint accounts during separation', body: 'Either holder may be able to withdraw from a joint account. Many people agree in writing on how it is used until things are settled.', minutes: 4 },
      { title: 'Tracking support payments', body: 'Keep a simple record of every payment’s date and amount. A clear history helps if a payment is late or missed.', minutes: 3 },
      { title: 'Splitting child costs fairly', body: 'Agree which costs are shared and in what proportion, then keep receipts. Mona tracks who paid and who owes.', minutes: 3 },
    ],
  },
  {
    group: 'Separation paperwork',
    lessons: [
      { title: 'Documents to gather', body: 'Tax returns, statements, pay slips, loan papers and insurance policies. Copies kept somewhere only you can reach.', minutes: 4 },
      { title: 'Talking to a lawyer or legal aid', body: 'Rules differ by state and country. Arrive with a list of accounts and debts and you will get more from the time you pay for.', minutes: 5 },
      { title: 'Updating beneficiaries', body: 'Retirement accounts and life insurance often pay whoever is named on the form, whatever a will says. Check each one.', minutes: 3 },
      { title: 'Changing names and addresses', body: 'Banks, employer, insurers, government agencies. A checklist and one afternoon covers most of it.', minutes: 3 },
    ],
  },
  {
    group: 'Credit and rebuilding',
    lessons: [
      { title: 'Reading your credit report', body: 'Look for accounts you don’t recognize, joint accounts and late payments. You can dispute errors for free.', minutes: 5 },
      { title: 'Building credit in your own name', body: 'A card in your name, kept at a low balance and paid on time, is the steadiest way to build a record.', minutes: 4 },
      { title: 'Paying down high-interest debt', body: 'Pay minimums on everything, then put any extra on the highest rate first. It costs least over time.', minutes: 4 },
      { title: 'Your emergency fund, explained', body: 'Three months of essentials is a cushion, so a surprise bill doesn’t become new debt.', minutes: 3 },
    ],
  },
]
