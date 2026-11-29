-- Mona: separation arrangements, the support payment record, settle-up payments
-- for shared child costs, and Mona Plus codes.
--
-- Every new user-owned table follows CLAUDE.md: RLS "own rows" to authenticated,
-- explicit grants, user_id defaulting to auth.uid(), and composite (id, user_id)
-- foreign keys so a row can only point at the same user's data.
--
-- Mona Plus codes are a deliberate exception, like ai_usage: users can't read the
-- codes table at all, can only read their own redemptions, and redeem through one
-- security-definer function. Codes are created by an admin with the service role.

-- Same-user reference targets ---------------------------------------------------

alter table debts      add constraint debts_id_user_key      unique (id, user_id);
alter table bank_items add constraint bank_items_id_user_key unique (id, user_id);

-- Support payment record --------------------------------------------------------

alter table income_sources add column support_since date;
update income_sources set support_since = date_trunc('month', created_at)::date where is_support and support_since is null;

alter table support_receipts
  add column status text not null default 'received' check (status in ('received', 'partial', 'late', 'missed')),
  add column expected_amount numeric(12,2) check (expected_amount >= 0),
  add column note text check (char_length(note) <= 200),
  add column bank_item_id uuid,
  add column created_at timestamptz not null default now(),
  add constraint support_receipts_amount_check check (amount >= 0) not valid,
  add constraint support_receipts_month_check check (extract(day from month) = 1) not valid,
  add constraint support_receipts_bank_item_fkey
    foreign key (bank_item_id, user_id) references bank_items (id, user_id) on delete set null (bank_item_id);
create index support_receipts_user_month on support_receipts (user_id, month);

-- Shared child costs: settle-up payments between them ---------------------------

alter table shared_child_costs
  add column kind text not null default 'cost' check (kind in ('cost', 'repayment')),
  add column note text check (char_length(note) <= 200),
  add constraint shared_child_costs_amount_check check (amount > 0) not valid,
  add constraint shared_child_costs_share_check check (her_share_pct between 0 and 100) not valid;

-- Arrangements -----------------------------------------------------------------

create table arrangements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  payer text not null check (payer in ('me', 'former_partner', 'split')),
  her_share_pct int not null default 50 check (her_share_pct between 0 and 100),
  category_id uuid,
  debt_id uuid,
  start_date date not null default current_date,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (category_id is null or debt_id is null),
  foreign key (category_id, user_id) references budget_categories (id, user_id) on delete set null (category_id),
  foreign key (debt_id, user_id) references debts (id, user_id) on delete set null (debt_id)
);

-- "Paid this month" marks for bills her former partner agreed to pay.
create table arrangement_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  arrangement_id uuid not null,
  month date not null check (extract(day from month) = 1),
  paid_on date,
  created_at timestamptz not null default now(),
  unique (arrangement_id, month),
  foreign key (arrangement_id, user_id) references arrangements (id, user_id) on delete cascade
);

do $$
declare t text;
begin
  foreach t in array array['arrangements', 'arrangement_payments']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own rows" on %I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated, service_role', t);
  end loop;
end $$;

-- Mona Plus codes ----------------------------------------------------------------

-- Codes are stored normalised: upper case letters and digits only.
create table plus_codes (
  code text primary key check (code ~ '^[A-Z0-9]{8,32}$'),
  plus_days int not null check (plus_days between 1 and 3660),
  uses_remaining int not null check (uses_remaining >= 0),
  expires_at timestamptz,
  note text,
  created_at timestamptz not null default now()
);
alter table plus_codes enable row level security;
revoke all on plus_codes from anon, authenticated;
grant select, insert, update, delete on plus_codes to service_role;

create table plus_redemptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  -- Plain text, not a foreign key: removing an old code must not take away Plus she already has.
  code text not null,
  redeemed_at timestamptz not null default now(),
  plus_until timestamptz not null,
  unique (user_id, code)
);
create index plus_redemptions_user on plus_redemptions (user_id, plus_until desc);
alter table plus_redemptions enable row level security;
create policy "read own redemptions" on plus_redemptions for select to authenticated using (user_id = (select auth.uid()));
revoke all on plus_redemptions from anon, authenticated;
grant select on plus_redemptions to authenticated;
grant select, insert, update, delete on plus_redemptions to service_role;

-- Every attempt, so guessing codes is rate limited. Only the function writes here.
create table plus_code_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now()
);
create index plus_code_attempts_user_time on plus_code_attempts (user_id, at);
alter table plus_code_attempts enable row level security;
revoke all on plus_code_attempts from anon, authenticated;
grant select, insert, update, delete on plus_code_attempts to service_role;

-- Redeems a code for the signed-in user. Returns {ok, plus_until} or {ok: false, reason}.
-- Reasons: invalid, expired, used_up, already_used, too_many_attempts.
-- It returns rather than raising, so the attempt is always logged.
create function public.redeem_plus_code(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  normalised text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
  c public.plus_codes%rowtype;
  current_until timestamptz;
  new_until timestamptz;
begin
  if uid is null then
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
revoke execute on function public.redeem_plus_code(text) from public, anon;
grant execute on function public.redeem_plus_code(text) to authenticated;
