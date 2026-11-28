-- Mona: table privileges.
--
-- Newer Supabase projects don't automatically expose new tables to the Data API,
-- so signed-in users need explicit grants. Row-Level Security (0001/0002) still
-- limits every grant to her own rows. The anon role gets nothing.
-- Every future table needs the same treatment in its own migration.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on
  profiles, income_sources, support_receipts, budget_categories, financial_accounts, debts,
  transactions, savings_goals, shared_child_costs, bank_connections, bank_items, bank_rules,
  checklist_progress, chat_threads
to authenticated, service_role;
