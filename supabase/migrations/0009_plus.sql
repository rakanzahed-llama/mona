-- Mona Plus: a Plus check, the document folder (table + private storage bucket) and
-- trusted helpers (read-only access to the sections she chooses).
--
-- Rules for this audience:
-- * Plus only gates adding new things (uploading, inviting). When Plus ends, she can
--   still see, download and delete everything she made, and helpers she added stay
--   until she removes them.
-- * A helper must sign in with two-step sign-in (aal2) to see anything, sees only
--   the sections she picked, read-only, and she can remove them at any time.

-- 1. Plus ----------------------------------------------------------------------

create function public.is_plus() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plus_redemptions where user_id = (select auth.uid()) and plus_until > now())
$$;
revoke execute on function public.is_plus() from public, anon;
grant execute on function public.is_plus() to authenticated, service_role;

-- Composite keys so documents can point only at her own rows.
alter table shared_child_costs add constraint shared_child_costs_id_user_key unique (id, user_id);
alter table support_receipts add constraint support_receipts_id_user_key unique (id, user_id);

-- 2. Trusted helpers -----------------------------------------------------------

create table helpers (
  id uuid primary key default gen_random_uuid(),
  -- The person sharing (her).
  user_id uuid not null references auth.users on delete cascade,
  -- Her first name when she invited them, so the helper never needs her profile.
  owner_name text not null default '' check (char_length(owner_name) <= 80),
  -- Her name for the helper, e.g. "Sam, legal aid".
  label text not null check (char_length(label) between 1 and 60),
  sections text[] not null check (
    cardinality(sections) between 1 and 6
    and sections <@ array['support', 'arrangements', 'child_costs', 'budget', 'accounts', 'documents']
  ),
  -- SHA-256 of the invite link's token; cleared once accepted. The token itself is never stored.
  invite_hash text unique,
  invite_expires_at timestamptz,
  helper_user_id uuid references auth.users on delete cascade,
  accepted_at timestamptz,
  last_viewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (helper_user_id is null or helper_user_id <> user_id),
  unique (user_id, helper_user_id)
);
create index helpers_helper on helpers (helper_user_id);
alter table helpers enable row level security;
-- She sees and removes her helpers; a helper sees and can leave the shares they have.
create policy "owner" on helpers for select to authenticated using (user_id = (select auth.uid()));
create policy "owner removes" on helpers for delete to authenticated using (user_id = (select auth.uid()));
create policy "owner edits" on helpers for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "helper" on helpers for select to authenticated using (helper_user_id = (select auth.uid()));
create policy "helper leaves" on helpers for delete to authenticated using (helper_user_id = (select auth.uid()));
create policy "two-step sign-in" on helpers as restrictive for all to authenticated using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
revoke all on helpers from anon, authenticated;
grant select, delete on helpers to authenticated;
-- She can rename a helper or change what they see; nothing else.
grant update (label, sections) on helpers to authenticated;
grant select, insert, update, delete on helpers to service_role;

/** True when the signed-in user is a helper of p_owner for p_section, with two-step sign-in done. */
create function public.helper_can_read(p_owner uuid, p_section text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
     and exists (
       select 1 from public.helpers h
       where h.user_id = p_owner and h.helper_user_id = (select auth.uid()) and p_section = any (h.sections)
     )
$$;
revoke execute on function public.helper_can_read(uuid, text) from public, anon;
grant execute on function public.helper_can_read(uuid, text) to authenticated, service_role;

/** The same check for a storage folder name (her user id as text). */
create function public.helper_can_read_folder(p_folder text, p_section text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
     and exists (
       select 1 from public.helpers h
       where h.user_id::text = p_folder and h.helper_user_id = (select auth.uid()) and p_section = any (h.sections)
     )
$$;
revoke execute on function public.helper_can_read_folder(text, text) from public, anon;
grant execute on function public.helper_can_read_folder(text, text) to authenticated, service_role;

/** She invites a helper (Mona Plus). Returns the one-time token for the link she shares herself. */
create function public.create_helper_invite(p_label text, p_sections text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  token text;
  new_id uuid;
begin
  if uid is null or not public.mfa_ok() then return jsonb_build_object('ok', false, 'reason', 'not_signed_in'); end if;
  if not public.is_plus() then return jsonb_build_object('ok', false, 'reason', 'needs_plus'); end if;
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

/** A helper accepts an invite. They must have two-step sign-in on and done in this session. */
create function public.accept_helper_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  h public.helpers%rowtype;
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'not_signed_in'); end if;
  if coalesce((auth.jwt() ->> 'aal'), '') <> 'aal2' then return jsonb_build_object('ok', false, 'reason', 'needs_two_step'); end if;
  select * into h from public.helpers
  where invite_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') and helper_user_id is null
  for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if h.invite_expires_at <= now() then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  if h.user_id = uid then return jsonb_build_object('ok', false, 'reason', 'own'); end if;
  if exists (select 1 from public.helpers where user_id = h.user_id and helper_user_id = uid) then
    return jsonb_build_object('ok', false, 'reason', 'already');
  end if;
  update public.helpers set helper_user_id = uid, accepted_at = now(), invite_hash = null, invite_expires_at = null where id = h.id;
  return jsonb_build_object('ok', true, 'owner_id', h.user_id, 'owner_name', h.owner_name);
end $$;
revoke execute on function public.accept_helper_invite(text) from public, anon;
grant execute on function public.accept_helper_invite(text) to authenticated;

/** Records when a helper last looked, so she can see it. */
create function public.helper_seen(p_owner uuid) returns void
language sql security definer set search_path = '' as $$
  update public.helpers set last_viewed_at = now()
  where user_id = p_owner and helper_user_id = (select auth.uid()) and coalesce((auth.jwt() ->> 'aal'), '') = 'aal2'
$$;
revoke execute on function public.helper_seen(uuid) from public, anon;
grant execute on function public.helper_seen(uuid) to authenticated;

-- Read-only access for helpers, by section. These add to (never replace) "own rows".
create policy "helper reads" on income_sources for select to authenticated
  using (public.helper_can_read(user_id, 'budget') or (is_support and public.helper_can_read(user_id, 'support')));
create policy "helper reads" on support_receipts for select to authenticated using (public.helper_can_read(user_id, 'support'));
create policy "helper reads" on budget_categories for select to authenticated using (public.helper_can_read(user_id, 'budget'));
create policy "helper reads" on savings_goals for select to authenticated using (public.helper_can_read(user_id, 'budget'));
create policy "helper reads" on transactions for select to authenticated using (public.helper_can_read(user_id, 'budget'));
create policy "helper reads" on financial_accounts for select to authenticated using (public.helper_can_read(user_id, 'accounts'));
create policy "helper reads" on debts for select to authenticated using (public.helper_can_read(user_id, 'accounts'));
create policy "helper reads" on arrangements for select to authenticated using (public.helper_can_read(user_id, 'arrangements'));
create policy "helper reads" on arrangement_payments for select to authenticated using (public.helper_can_read(user_id, 'arrangements'));
create policy "helper reads" on shared_child_costs for select to authenticated using (public.helper_can_read(user_id, 'child_costs'));

-- 3. Document folder -------------------------------------------------------------

create table documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  kind text not null default 'other' check (kind in ('agreement', 'court_order', 'receipt', 'statement', 'letter', 'other')),
  -- "<her user id>/<file id>.<ext>" in the private "documents" bucket.
  storage_path text not null unique check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$'),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes int not null check (size_bytes between 1 and 10485760),
  document_date date,
  note text check (char_length(note) <= 300),
  child_cost_id uuid,
  support_receipt_id uuid,
  arrangement_id uuid,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (split_part(storage_path, '/', 1) = user_id::text),
  foreign key (child_cost_id, user_id) references shared_child_costs (id, user_id) on delete set null (child_cost_id),
  foreign key (support_receipt_id, user_id) references support_receipts (id, user_id) on delete set null (support_receipt_id),
  foreign key (arrangement_id, user_id) references arrangements (id, user_id) on delete set null (arrangement_id)
);
create index documents_user_created on documents (user_id, created_at desc);
alter table documents enable row level security;
create policy "own rows" on documents for select to authenticated using (user_id = (select auth.uid()));
-- Adding a document needs Mona Plus. Seeing, renaming and deleting never do.
create policy "own rows, add with Plus" on documents for insert to authenticated with check (user_id = (select auth.uid()) and (select public.is_plus()));
create policy "own rows, edit" on documents for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows, delete" on documents for delete to authenticated using (user_id = (select auth.uid()));
create policy "helper reads" on documents for select to authenticated using (public.helper_can_read(user_id, 'documents'));
create policy "two-step sign-in" on documents as restrictive for all to authenticated using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
revoke all on documents from anon;
grant select, insert, update, delete on documents to authenticated, service_role;

-- The private bucket. Up to 10 MB a file; PDFs and photos only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "documents: her files" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.mfa_ok()));
create policy "documents: upload with Plus" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.mfa_ok()) and (select public.is_plus()));
create policy "documents: delete hers" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.mfa_ok()));
create policy "documents: helpers read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.helper_can_read_folder((storage.foldername(name))[1], 'documents'));
