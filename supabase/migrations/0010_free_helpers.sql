-- Phase 8.2: trusted helpers are free (DESIGN.md section 5: Plus only includes things
-- that cost us money to run). Inviting a helper no longer checks public.is_plus().
-- Everything else about invites is unchanged: signed in with any second step done,
-- at most 5 helpers, a one-time token stored only as a hash, valid for 7 days.
-- No new tables. Documents still need Plus to add (policies in 0009 are unchanged).

create or replace function public.create_helper_invite(p_label text, p_sections text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  token text;
  new_id uuid;
begin
  if uid is null or not public.mfa_ok() then return jsonb_build_object('ok', false, 'reason', 'not_signed_in'); end if;
  if (select count(*) from public.helpers where user_id = uid) >= 5 then return jsonb_build_object('ok', false, 'reason', 'too_many'); end if;
  token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.helpers (user_id, owner_name, label, sections, invite_hash, invite_expires_at)
  values (uid, coalesce((select left(first_name, 80) from public.profiles where user_id = uid), ''), left(trim(p_label), 60), p_sections,
          encode(sha256(convert_to(token, 'UTF8')), 'hex'), now() + interval '7 days')
  returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id, 'token', token);
end $$;
revoke execute on function public.create_helper_invite(text, text[]) from public, anon;
grant execute on function public.create_helper_invite(text, text[]) to authenticated;
