-- Phase 8.4: the Goals tab (DESIGN.md section 4.2).
--
-- savings_goals gets what the goal is for (`kind`) and how she plans to get there:
-- a fixed amount each month or each week (`cadence`; monthly_contribution always
-- holds the monthly amount, so the budget maths is unchanged) and/or her Sunday
-- leftovers (`sunday_leftovers`, which don't change the budget).
--
-- goal_contributions records money she put toward a goal. Mona never moves money:
-- a row is a note of what she did (or will do) in her own bank.
--
-- Table rules from CLAUDE.md: RLS "own rows" to authenticated, the restrictive
-- two-step policy, explicit grants, user_id defaulting to auth.uid(), a composite
-- (id, user_id) foreign key, and a helper-read policy (goals are part of the
-- "budget" section a trusted helper can be given).

alter table savings_goals
  add column kind text not null default 'other'
    check (kind in ('feeling_safe', 'home', 'kids', 'freedom', 'future', 'other')),
  add column cadence text not null default 'month' check (cadence in ('month', 'week')),
  add column sunday_leftovers boolean not null default false,
  add constraint savings_goals_id_user_key unique (id, user_id);

update savings_goals set kind = 'feeling_safe' where is_emergency_fund;

create table goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  goal_id uuid not null,
  amount numeric(12,2) not null check (amount > 0 and amount <= 1000000),
  contributed_on date not null default current_date,
  source text not null default 'manual' check (source in ('manual', 'sunday_leftover', 'plan')),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references savings_goals (id, user_id) on delete cascade
);
create index goal_contributions_user_date on goal_contributions (user_id, contributed_on);

alter table goal_contributions enable row level security;
create policy "own rows" on goal_contributions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "two-step sign-in" on goal_contributions as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "helper reads" on goal_contributions for select to authenticated
  using (public.helper_can_read(user_id, 'budget'));
revoke all on goal_contributions from anon;
grant select, insert, update, delete on goal_contributions to authenticated, service_role;
