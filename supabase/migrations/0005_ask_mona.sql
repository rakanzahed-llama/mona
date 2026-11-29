-- Mona: Ask Mona.
--
-- * ai_usage logs every Ask Mona request (tokens and estimated cost) for per-user
--   rate limits and the monthly cost cap. She can read her own rows but cannot
--   add, change or delete them, so she can't reset her own limits: only the
--   server (service_role) writes here. This is a deliberate exception to the
--   usual "own rows for all" policy.
-- * chat_threads keeps the exact API history in `messages` (it must be replayed
--   unchanged), plus what the screen shows (`display`) and the confirmation cards
--   (`proposals`).

create table ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  status text not null default 'started' check (status in ('started', 'done', 'failed')),
  model text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cache_read_tokens int not null default 0,
  cache_write_tokens int not null default 0,
  cost_usd numeric(10, 6) not null default 0
);
create index ai_usage_user_time on ai_usage (user_id, created_at);

alter table ai_usage enable row level security;
create policy "read own usage" on ai_usage for select to authenticated using (user_id = (select auth.uid()));
revoke all on ai_usage from anon, authenticated;
grant select on ai_usage to authenticated;
grant select, insert, update, delete on ai_usage to service_role;

alter table chat_threads
  add column display jsonb not null default '[]'::jsonb,
  add column proposals jsonb not null default '{}'::jsonb,
  alter column user_id set default auth.uid();
create index chat_threads_user_updated on chat_threads (user_id, updated_at desc);
