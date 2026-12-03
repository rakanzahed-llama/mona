-- Phase 8.5: Your path (DESIGN.md section 4.3).
--
-- Two choices on her profile, so the Steady steps can be worked out from her data:
-- - no_debts: she ticked "I don't have any debts" on What's mine (Steady step 4).
-- - steady_seen_at: when she saw the "You're steady" screen, so it shows only once.
--
-- No new tables. profiles already has RLS ("own rows"), the two-step policy and its
-- grants; new columns are covered by them.

alter table profiles
  add column no_debts boolean not null default false,
  add column steady_seen_at timestamptz;
