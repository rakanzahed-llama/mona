-- Phase 8.7: A big sum (a settlement, life insurance, an inheritance, a house sale or a
-- share of retirement savings) and her plan for it, at /big-sum.
--
-- Mona never moves money. A row records what she received and which steps of the plan
-- she has done (`done`: [{ "key": "cushion", "amount": 1650, "on": "2026-12-05" }, ...]).
-- The plan itself is worked out by bigSumPlan() in src/lib/finance.ts.
--
-- - account_id: the account in What's mine where the money is kept, if she said.
-- - extra_months: months of essentials to keep ready on top of the safety cushion.
-- - tax_set_aside: an amount she chose to keep for tax (Mona never works out tax).
--
-- Table rules from CLAUDE.md: RLS "own rows" to authenticated, the restrictive
-- two-step policy, explicit grants, user_id defaulting to auth.uid(), a composite
-- (id, user_id) foreign key, and a helper-read policy (part of the "accounts" section
-- a trusted helper can be given, like What's mine).

-- For the composite foreign key below (as 0011 did for savings_goals).
alter table financial_accounts add constraint financial_accounts_id_user_key unique (id, user_id);

create table big_sums (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null default 'other'
    check (kind in ('settlement', 'life_insurance', 'inheritance', 'house_sale', 'retirement_split', 'other')),
  amount numeric(14,2) not null check (amount > 0 and amount <= 100000000),
  received_on date not null default current_date,
  account_id uuid,
  extra_months smallint not null default 3 check (extra_months between 0 and 12),
  tax_set_aside numeric(14,2) check (tax_set_aside is null or (tax_set_aside >= 0 and tax_set_aside <= 100000000)),
  done jsonb not null default '[]'::jsonb check (jsonb_typeof(done) = 'array' and jsonb_array_length(done) <= 200),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references financial_accounts (id, user_id) on delete set null (account_id)
);
create index big_sums_user on big_sums (user_id, received_on);

alter table big_sums enable row level security;
create policy "own rows" on big_sums for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "two-step sign-in" on big_sums as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "helper reads" on big_sums for select to authenticated
  using (public.helper_can_read(user_id, 'accounts'));
revoke all on big_sums from anon;
grant select, insert, update, delete on big_sums to authenticated, service_role;
