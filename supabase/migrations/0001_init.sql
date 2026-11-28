-- Mona: initial schema. Every table is private to its owner via Row-Level Security.

create type owner_tag as enum ('mine', 'joint', 'former_partner');
create type bucket as enum ('fixed', 'variable', 'flexible');

create table profiles (
  user_id uuid primary key references auth.users on delete cascade,
  first_name text not null default '',
  situation text check (situation in ('separated','divorced','widowed','starting_fresh','prefer_not_to_say')),
  involvement text check (involvement in ('me','shared','partner','new')),
  shares_child_costs boolean not null default false,
  child_cost_share_pct int not null default 50 check (child_cost_share_pct between 0 and 100),
  auto_include_known_vendors boolean not null default false,
  discreet_mode boolean not null default false,
  created_at timestamptz not null default now()
);

create table income_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  amount numeric(12,2) not null check (amount >= 0),
  frequency text not null default 'monthly',
  pay_day int not null default 1 check (pay_day between 1 and 28),
  owner owner_tag not null default 'mine',
  is_support boolean not null default false,
  created_at timestamptz not null default now()
);

-- Tracks whether a support payment arrived in a given month.
create table support_receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  income_source_id uuid not null references income_sources on delete cascade,
  month date not null,              -- first day of the month
  received_on date,
  amount numeric(12,2),
  unique (income_source_id, month)
);

-- Fixed bills, variable essentials and flexible categories in one table.
create table budget_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  bucket bucket not null,
  monthly_limit numeric(12,2) not null default 0 check (monthly_limit >= 0),
  due_day int check (due_day between 1 and 28),       -- fixed bills only
  owner owner_tag not null default 'mine',
  split_pct int check (split_pct between 0 and 100),  -- display only; limit is her share
  sort_order int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table financial_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  institution text,
  account_type text not null check (account_type in ('checking','savings','retirement','investment','property','other')),
  balance numeric(14,2) not null default 0,
  owner owner_tag not null default 'mine',
  updated_at timestamptz not null default now()
);

create table debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  lender text,
  balance numeric(14,2) not null default 0,
  interest_rate numeric(5,2),
  minimum_payment numeric(12,2) not null default 0,
  owner owner_tag not null default 'mine',
  note text,
  updated_at timestamptz not null default now()
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  category_id uuid not null references budget_categories on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  spent_on date not null,
  note text,
  payment_method text,
  source text not null default 'manual' check (source in ('manual','bank','csv','mona')),
  created_at timestamptz not null default now()
);
create index transactions_user_date on transactions (user_id, spent_on);

create table savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  is_emergency_fund boolean not null default false,
  target_amount numeric(12,2),      -- null for the emergency fund (computed: 3 x essentials)
  current_amount numeric(12,2) not null default 0,
  monthly_contribution numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create unique index one_emergency_fund on savings_goals (user_id) where is_emergency_fund;

create table shared_child_costs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  amount numeric(12,2) not null,
  her_share_pct int not null default 50,
  paid_by text not null check (paid_by in ('me','former_partner')),
  incurred_on date not null default current_date,
  settled boolean not null default false
);

create table bank_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  provider text not null,                 -- 'csv', 'plaid', 'lean', ...
  institution text not null,
  account_names text[] not null default '{}',
  provider_ref text,                      -- provider item id; never store bank credentials
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

create table bank_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  connection_id uuid references bank_connections on delete set null,
  external_id text,                       -- provider transaction id, for de-duplication
  description text not null,
  amount numeric(12,2) not null,          -- positive = money out, negative = money in
  posted_on date not null,
  account_name text,
  status text not null default 'review' check (status in ('review','included','skipped')),
  suggested_category_id uuid references budget_categories on delete set null,
  suggest_skip boolean not null default false,
  reason text,
  skipped_by_rule boolean not null default false,
  auto_included boolean not null default false,
  transaction_id uuid references transactions on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, external_id)
);

create table bank_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  match_text text not null,               -- lower-case; matches if description contains it
  display_name text not null,             -- Title Case
  action text not null check (action in ('skip','categorize')),
  category_id uuid references budget_categories on delete cascade,
  learned boolean not null default false, -- created automatically from Include / Always skip
  created_at timestamptz not null default now(),
  unique (user_id, match_text, action)
);

create table checklist_progress (
  user_id uuid not null references auth.users on delete cascade,
  task_key text not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, task_key)
);

create table chat_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text,
  messages jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Row-Level Security: each user sees and changes only her own rows.
do $$
declare t text;
begin
  foreach t in array array['profiles','income_sources','support_receipts','budget_categories','financial_accounts','debts','transactions','savings_goals','shared_child_costs','bank_connections','bank_items','bank_rules','checklist_progress','chat_threads']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own rows" on %I for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Create a profile when someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
