# Mona: project instructions for Claude Code

Mona is a personal finance web app for women managing household money on their own after separation, divorce, widowhood or another big life change. It pairs a calm dashboard with an AI companion, "Ask Mona".

- Full spec: `docs/SPEC.md`
- Build order and phase prompts: `docs/BUILD_PLAN.md`
- Working UX prototype: `prototype/index.html`. Open it in a browser. It is the reference for screens, copy, tone and the financial logic. It is a single HTML file with in-memory state; do NOT copy its architecture. Ignore its `claude.use(...)` calls (they only work inside claude.ai).
- Database: `supabase/migrations/0001_init.sql`

## Stack
- TanStack Start (React 19, Vite, file-based routing), TypeScript strict
- Tailwind CSS v4. Fonts: Fraunces (headings), Plus Jakarta Sans (body and numbers, tabular figures)
- Supabase: Postgres, Auth (email/password + Google/Apple), Row-Level Security on every table
- TanStack Query for data fetching, with optimistic updates
- Ask Mona: Anthropic API, called only from the server. Never expose the API key to the browser.
- Vitest for unit tests, Playwright for end-to-end tests
- Deploy target: Vercel or Cloudflare. Installable as a PWA.

## Financial model: the single source of truth
All numbers come from one pure TypeScript module (`src/lib/finance.ts`). The UI, Ask Mona's tools and exports all call it. Never compute money figures anywhere else.

1. Buckets. Every budget category has a bucket: `fixed` (bills with a due day, including minimum debt payments), `variable` (essentials such as groceries and transport) or `flexible`.
2. `essentials = sum(fixed limits) + sum(variable limits)`
3. `savings = sum(monthly contribution of all savings goals)`
4. `flexibleAllowance = income - essentials - savings`
5. "Left to spend this month" = `flexibleAllowance - flexible spending this month`. This is the headline number.
6. Weekly flexible budget = `max(0, flexibleAllowance) * 12 / 52`. Weeks start Monday. "Left this week" = weekly budget minus flexible spending since Monday (or since the 1st, whichever is later), never more than the month's remainder.
7. A transaction reduces only its own category. Variable spending past its category limit spills into flexible money. It is never double counted.
8. Ownership. Every account, debt and income has an owner: `mine`, `joint` or `former_partner`. The user's net position = assets owned `mine` minus debts owned `mine`. Joint items are shown in their own section and are NEVER counted in her net position. Former-partner items are recorded for reference only.
9. Emergency fund target = `3 x essentials` by default. She can set her own target on Goals (stored in the emergency fund goal's `target_amount`); blank goes back to automatic. Progress = sum of balances of `savings` accounts owned `mine`.
10. A joint bill is entered as her share. `split_pct` is kept for display only.
11. If flexibleAllowance is negative, show a plain-language warning: "Your plan is $X short each month. Money in, bills and essentials, saving..."

Acceptance numbers (the "Sarah" demo household, must pass in unit tests): income 3,000; fixed 1,400; variable 650; essentials 2,050; savings 250; flexible allowance 700; weekly 161.54; individual assets 10,700; debts 3,500; net position 7,200; joint assets 4,000 and joint debts 1,200 (excluded); emergency target 6,150.

## Bank and imports
- Every imported transaction lands in a review inbox (`bank_items`, status `review`). Nothing counts in the budget until she taps Include, which creates a `transactions` row.
- Suggestions: money in, transfers between her accounts, bills already in the budget and likely duplicates are suggested as Skip, each with a reason shown. Spending gets a suggested category.
- Rules (`bank_rules`): "Always skip this vendor" creates a skip rule. Later matches go straight to Skipped with the text "Transactions from this vendor are skipped." and an "Include this one" button. Including a vendor creates or updates a category rule. Users can add rules manually ("If the description contains X, then skip / put in category Y"). Show vendor names in Title Case.
- Optional toggle: auto-include vendors she has included before. Everything else still waits for review. Every action is undoable.
- Phase 1 is CSV upload. Live bank connections (Plaid in the US, Lean or Tarabut in the GCC) come later behind a provider interface.

## Ask Mona
- Read tools: `get_money_overview`, `list_budgets`, `list_recent_spending`, `list_bills`, `list_goals`, `list_bank_inbox`
- Write tools: `add_spending`, `set_budget`. These NEVER write directly. They return a pending proposal, and the UI renders a confirmation card (amount, category, date, budget impact) with Confirm and Cancel. Data changes only when she taps Confirm.
- Tone: calm, warm, plain words, no jargon, no judgement, short answers (about 110 words). Bold the key number. Acknowledge stress before numbers. For legal, tax or investment decisions, give general information and suggest a professional or legal aid.
- Rate-limit per user and cap monthly AI cost per user.
- The system prompt is in `docs/SPEC.md`. Keep it in one file so it can be reviewed.

## Safety and privacy (non-negotiable)
- RLS on every table. Each user can only read and write rows where `user_id = auth.uid()`. Write tests that prove one user cannot read another's data.
- Every new table needs, in its migration: RLS with the "own rows" policy `to authenticated`, explicit grants to `authenticated` and `service_role` (this project does not auto-expose new tables; see `0003_grants.sql`), and composite `(id, user_id)` foreign keys for references to other user-owned tables (see `0002_harden.sql`). Add it to `tests/rls/isolation.test.ts`. Apply with `npm run db:push`, then `npm run db:types`. One deliberate exception: `ai_usage` (Ask Mona limits) is read-only for users and written only by the server with the service role, so she can't reset her own limits; its tests are in `tests/rls/mona.test.ts`.
- Design for financial abuse: a quick-exit button that leaves the app instantly, an optional discreet app name and icon, notifications that never show amounts or details, two-factor sign-in, and a "Delete my data" that really deletes.
- No secrets in client code. Validate every server input with Zod.
- Every screen with advice carries "General information, not financial or legal advice" where relevant.

## Voice and design
- Calm, empowering, non-judgemental, clear. No Wall Street jargon. No exclamation-mark cheerleading.
- Warm cream backgrounds, sage for "on track", slate for joint, amber and rose only for status. Copy the colour tokens and spacing from the prototype's `:root` CSS.
- Mobile first: bottom tab bar on phones (Home, Budget, Afford, Mona, More), sidebar on desktop.
- "Add spending" is available from Home, Budget, Can I afford it?, My financial life and Bank & imports.

## Working rules
- Work in the phases in `docs/BUILD_PLAN.md`. Finish, test and commit each phase before starting the next.
- Write unit tests for `finance.ts` before building UI on it.
- Run typecheck, lint and tests before every commit.
- Ask before adding a new paid service or dependency with a cost.
