-- Mona Phase 7: two-step sign-in enforced by the database, a private error log,
-- and push reminders.

-- 1. Two-step sign-in ------------------------------------------------------------
--
-- Once she has a verified authenticator app, every table refuses her data until
-- this session has passed the second step (aal2). A restrictive policy is ANDed
-- with the existing "own rows" policies, so it can only take access away.

create function public.mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
      or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
$$;
revoke execute on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated, service_role;

-- 2. Push reminders --------------------------------------------------------------

alter table profiles
  add column notify_bills boolean not null default true,
  add column notify_support boolean not null default true,
  add column notify_arrangements boolean not null default true,
  add column notify_review boolean not null default true;

-- One row per device she turned reminders on for. No amounts or details are ever sent.
create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  last_sent_on date,
  unique (user_id, endpoint)
);
alter table push_subscriptions enable row level security;
create policy "own rows" on push_subscriptions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on push_subscriptions from anon;
grant select, insert, update, delete on push_subscriptions to authenticated, service_role;

-- The restrictive two-step policy on every table that holds her data.
do $$
declare t text;
begin
  foreach t in array array['profiles','income_sources','support_receipts','budget_categories','financial_accounts','debts','transactions','savings_goals','shared_child_costs','bank_connections','bank_items','bank_rules','checklist_progress','chat_threads','arrangements','arrangement_payments','ai_usage','plus_redemptions','push_subscriptions']
  loop
    execute format('create policy "two-step sign-in" on %I as restrictive for all to authenticated using ((select public.mfa_ok())) with check ((select public.mfa_ok()))', t);
  end loop;
end $$;

-- Redeeming a code runs as the database owner, so it checks the second step itself.
create or replace function public.redeem_plus_code(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  normalised text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
  c public.plus_codes%rowtype;
  current_until timestamptz;
  new_until timestamptz;
begin
  if uid is null or not public.mfa_ok() then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if (select count(*) from public.plus_code_attempts where user_id = uid and at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_attempts');
  end if;
  insert into public.plus_code_attempts (user_id) values (uid);

  select * into c from public.plus_codes where code = normalised for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if c.expires_at is not null and c.expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;
  if exists (select 1 from public.plus_redemptions where user_id = uid and code = c.code) then
    return jsonb_build_object('ok', false, 'reason', 'already_used');
  end if;
  if c.uses_remaining <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'used_up');
  end if;

  select max(plus_until) into current_until from public.plus_redemptions where user_id = uid;
  new_until := greatest(now(), coalesce(current_until, now())) + make_interval(days => c.plus_days);
  update public.plus_codes set uses_remaining = uses_remaining - 1 where code = c.code;
  insert into public.plus_redemptions (user_id, code, plus_until) values (uid, c.code, new_until);
  return jsonb_build_object('ok', true, 'plus_until', new_until, 'days', c.plus_days);
end $$;

-- 3. Error log -------------------------------------------------------------------
--
-- Written only by the server (service role), after scrubbing amounts, emails and
-- long numbers. Users can't read or write it. Kept 90 days, and deleted with her account.

create table error_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users on delete cascade,
  source text not null check (source in ('client', 'server')),
  route text check (char_length(route) <= 200),
  message text not null check (char_length(message) <= 500),
  stack text check (char_length(stack) <= 4000),
  release text check (char_length(release) <= 60),
  user_agent text check (char_length(user_agent) <= 300)
);
create index error_reports_time on error_reports (created_at);
create index error_reports_user_time on error_reports (user_id, created_at);
alter table error_reports enable row level security;
revoke all on error_reports from anon, authenticated;
grant select, insert, update, delete on error_reports to service_role;
