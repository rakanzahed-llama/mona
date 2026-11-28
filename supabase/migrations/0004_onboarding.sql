-- Mona: onboarding.
--
-- * profiles.onboarded_at marks a finished onboarding.
-- * budget_categories.system_key marks a category Mona keeps in step for her,
--   such as "Minimum debt payments" (the sum of minimums on her own debts).
-- * complete_onboarding() saves every onboarding answer in one transaction, so a
--   failure part-way can't leave a half-made plan. It runs as the caller
--   (security invoker): Row-Level Security still applies to every row it writes,
--   and every row belongs to auth.uid(). The amounts are worked out in the app by
--   src/lib/finance.ts; this function only stores them.

alter table profiles add column onboarded_at timestamptz;

alter table budget_categories
  add column system_key text check (system_key in ('debt_minimums'));
create unique index one_system_key on budget_categories (user_id, system_key) where system_key is not null;

create function public.complete_onboarding(
  p_profile jsonb,
  p_income jsonb,
  p_categories jsonb,
  p_accounts jsonb,
  p_debts jsonb,
  p_goals jsonb
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  -- Lock her profile row so two submissions can't both get through.
  perform 1 from public.profiles where user_id = me and onboarded_at is null for update;
  if not found then
    raise exception 'Onboarding is already complete' using errcode = 'P0001';
  end if;

  update public.profiles set
    first_name = coalesce(nullif(left(trim(p_profile->>'first_name'), 80), ''), first_name),
    situation = p_profile->>'situation',
    involvement = p_profile->>'involvement',
    shares_child_costs = (p_profile->>'shares_child_costs')::boolean,
    child_cost_share_pct = (p_profile->>'child_cost_share_pct')::int,
    onboarded_at = now()
  where user_id = me;

  insert into public.income_sources (user_id, name, amount, pay_day, owner, is_support)
  select me, x.name, x.amount, x.pay_day, x.owner, x.is_support
  from jsonb_to_recordset(p_income) as x(name text, amount numeric, pay_day int, owner public.owner_tag, is_support boolean);

  insert into public.budget_categories (user_id, name, bucket, monthly_limit, due_day, owner, sort_order, system_key)
  select me, x.name, x.bucket, x.monthly_limit, x.due_day, x.owner, x.sort_order, x.system_key
  from jsonb_to_recordset(p_categories) as x(name text, bucket public.bucket, monthly_limit numeric, due_day int, owner public.owner_tag, sort_order int, system_key text);

  insert into public.financial_accounts (user_id, name, account_type, balance, owner)
  select me, x.name, x.account_type, x.balance, x.owner
  from jsonb_to_recordset(p_accounts) as x(name text, account_type text, balance numeric, owner public.owner_tag);

  insert into public.debts (user_id, name, balance, interest_rate, minimum_payment, owner)
  select me, x.name, x.balance, x.interest_rate, x.minimum_payment, x.owner
  from jsonb_to_recordset(p_debts) as x(name text, balance numeric, interest_rate numeric, minimum_payment numeric, owner public.owner_tag);

  insert into public.savings_goals (user_id, title, is_emergency_fund, target_amount, current_amount, monthly_contribution)
  select me, x.title, x.is_emergency_fund, x.target_amount, coalesce(x.current_amount, 0), x.monthly_contribution
  from jsonb_to_recordset(p_goals) as x(title text, is_emergency_fund boolean, target_amount numeric, current_amount numeric, monthly_contribution numeric);
end $$;

revoke all on function public.complete_onboarding(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.complete_onboarding(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;
