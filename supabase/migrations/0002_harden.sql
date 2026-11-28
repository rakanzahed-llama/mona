-- Mona: hardening on top of 0001.
--
-- 1. Cross-user references. Foreign-key checks ignore Row-Level Security, so with
--    plain FKs one user could point a row at another user's category or income
--    source (if she knew its id). Composite (id, user_id) keys make every
--    reference stay inside the same user's data.
-- 2. Policies apply to signed-in users only; the anon role gets no table access.
-- 3. user_id defaults to the signed-in user.
-- 4. The sign-up trigger keeps the first name given at sign-up.

-- 1. Same-user references -------------------------------------------------------

alter table income_sources    add constraint income_sources_id_user_key    unique (id, user_id);
alter table budget_categories add constraint budget_categories_id_user_key unique (id, user_id);
alter table transactions      add constraint transactions_id_user_key      unique (id, user_id);
alter table bank_connections  add constraint bank_connections_id_user_key  unique (id, user_id);

alter table support_receipts drop constraint support_receipts_income_source_id_fkey,
  add constraint support_receipts_income_source_fkey
  foreign key (income_source_id, user_id) references income_sources (id, user_id) on delete cascade;

alter table transactions drop constraint transactions_category_id_fkey,
  add constraint transactions_category_fkey
  foreign key (category_id, user_id) references budget_categories (id, user_id) on delete restrict;

alter table bank_items drop constraint bank_items_connection_id_fkey,
  add constraint bank_items_connection_fkey
  foreign key (connection_id, user_id) references bank_connections (id, user_id) on delete set null (connection_id);

alter table bank_items drop constraint bank_items_suggested_category_id_fkey,
  add constraint bank_items_suggested_category_fkey
  foreign key (suggested_category_id, user_id) references budget_categories (id, user_id) on delete set null (suggested_category_id);

alter table bank_items drop constraint bank_items_transaction_id_fkey,
  add constraint bank_items_transaction_fkey
  foreign key (transaction_id, user_id) references transactions (id, user_id) on delete set null (transaction_id);

alter table bank_rules drop constraint bank_rules_category_id_fkey,
  add constraint bank_rules_category_fkey
  foreign key (category_id, user_id) references budget_categories (id, user_id) on delete cascade;

-- 2-3. Policies, grants and defaults ------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['profiles','income_sources','support_receipts','budget_categories','financial_accounts','debts','transactions','savings_goals','shared_child_costs','bank_connections','bank_items','bank_rules','checklist_progress','chat_threads']
  loop
    execute format('drop policy "own rows" on %I', t);
    execute format('create policy "own rows" on %I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on %I from anon', t);
    execute format('alter table %I alter column user_id set default auth.uid()', t);
  end loop;
end $$;

-- 4. Sign-up trigger -----------------------------------------------------------

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, first_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'first_name', ''), 80));
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
