-- Phase 8.6: Sunday check-in (DESIGN.md section 4.4).
--
-- Two choices on her profile:
-- - checkin_week: the Monday of the last week she finished the check-in for (she put
--   the leftover toward a goal or chose "Keep it this week"), so Home stops showing
--   the card for that week. The money she put aside is a goal_contributions row with
--   source 'sunday_leftover'.
-- - notify_checkin: the optional Sunday reminder. Off until she turns it on.
--
-- No new tables. profiles already has RLS ("own rows"), the two-step policy and its
-- grants; new columns are covered by them.

alter table profiles
  add column checkin_week date,
  add column notify_checkin boolean not null default false;
