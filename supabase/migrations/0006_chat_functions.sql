-- Mona: atomic updates for Ask Mona threads.
--
-- Both run as the caller (security invoker), so Row-Level Security applies and a
-- user can only touch her own threads.

-- Confirm / Cancel on a card. Only a pending card can be decided, so a double tap
-- (or two tabs) can't apply the same change twice. A confirmed card can be marked
-- failed if saving the change didn't work. Returns true if the status changed.
create function public.set_proposal_status(p_thread uuid, p_proposal text, p_status text) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  current_status text;
begin
  if p_status not in ('confirmed', 'cancelled', 'failed') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  select proposals -> p_proposal ->> 'status' into current_status
  from public.chat_threads where id = p_thread and user_id = (select auth.uid()) for update;
  if current_status is null then return false; end if;
  if not (current_status = 'pending' or (current_status = 'confirmed' and p_status = 'failed')) then return false; end if;
  update public.chat_threads
  set proposals = jsonb_set(proposals, array[p_proposal, 'status'], to_jsonb(p_status))
  where id = p_thread and user_id = (select auth.uid());
  return true;
end $$;

-- Saves one finished turn. New cards are merged in (proposals || p_proposals) so a
-- card she confirmed while Mona was replying keeps its status.
create function public.save_chat_turn(p_thread uuid, p_messages jsonb, p_display jsonb, p_proposals jsonb, p_title text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.chat_threads
  set messages = p_messages,
      display = p_display,
      proposals = proposals || p_proposals,
      title = coalesce(title, left(p_title, 80)),
      updated_at = now()
  where id = p_thread and user_id = (select auth.uid());
  if not found then
    raise exception 'Thread not found' using errcode = 'P0002';
  end if;
end $$;

revoke all on function public.set_proposal_status(uuid, text, text) from public, anon;
revoke all on function public.save_chat_turn(uuid, jsonb, jsonb, jsonb, text) from public, anon;
grant execute on function public.set_proposal_status(uuid, text, text) to authenticated;
grant execute on function public.save_chat_turn(uuid, jsonb, jsonb, jsonb, text) to authenticated;
