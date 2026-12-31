-- Recipient-controlled blocking, private to the participant who sets it.
begin;
create table bulletin_private.message_blocks(
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker_id,blocked_id),
  check(blocker_id<>blocked_id)
);
alter table bulletin_private.message_blocks enable row level security;
revoke all on bulletin_private.message_blocks from public,anon,authenticated,service_role;
grant all on bulletin_private.message_blocks to service_role;
create policy message_blocks_service_only on bulletin_private.message_blocks for all to service_role using(true) with check(true);
create index message_blocks_blocked_idx on bulletin_private.message_blocks(blocked_id);
create function bulletin_private.bulletin_pair_lock(a uuid,b uuid) returns void
language sql volatile set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended(least(a,b)::text||':'||greatest(a,b)::text,9))
$$;
create function bulletin_private.bulletin_pair_blocked(a uuid,b uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select 1 from bulletin_private.message_blocks s where
    (s.blocker_id=a and s.blocked_id=b) or (s.blocker_id=b and s.blocked_id=a))
$$;
revoke all on function bulletin_private.bulletin_pair_lock(uuid,uuid),bulletin_private.bulletin_pair_blocked(uuid,uuid) from public,anon,authenticated,service_role;
create function bulletin_private.bulletin_block_thread(p_thread uuid,p_blocked boolean) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); peer uuid;
begin
  if u is null or p_blocked is null or not bulletin_private.bulletin_identity_verified() then
    raise exception 'Conversation unavailable.' using errcode='42501';
  end if;
  select case when buyer_id=u then seller_id else buyer_id end into peer
  from public.bulletin_threads where id=p_thread and u in(buyer_id,seller_id);
  if not found then raise exception 'Conversation unavailable.' using errcode='42501'; end if;
  perform bulletin_private.bulletin_pair_lock(u,peer);
  if p_blocked then
    insert into bulletin_private.message_blocks(blocker_id,blocked_id) values(u,peer) on conflict do nothing;
  else
    delete from bulletin_private.message_blocks where blocker_id=u and blocked_id=peer;
  end if;
end $$;
create function public.bulletin_block_thread(p_thread uuid,p_blocked boolean) returns void
language sql security invoker set search_path='' as $$
  select bulletin_private.bulletin_block_thread(p_thread,p_blocked)
$$;
revoke all on function bulletin_private.bulletin_block_thread(uuid,boolean),public.bulletin_block_thread(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function bulletin_private.bulletin_block_thread(uuid,boolean),public.bulletin_block_thread(uuid,boolean) to authenticated;
create or replace function bulletin_private.bulletin_start_thread(p_listing uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); item public.bulletin_public_feed; result uuid;
begin
  if u is null or not public.bulletin_identity_verified() then raise exception 'Verify email and phone before messaging.'; end if;
  select * into item from public.bulletin_public_feed where id=p_listing;
  if not found or u=item.seller_id then raise exception 'Listing unavailable for messaging.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,1));
  perform bulletin_private.bulletin_pair_lock(u,item.seller_id);
  if bulletin_private.bulletin_pair_blocked(u,item.seller_id) then raise exception 'Conversation unavailable.'; end if;
  select id into result from public.bulletin_threads where listing_id=p_listing and buyer_id=u;
  if found then return result; end if;
  if (select count(*) from public.bulletin_threads where buyer_id=u and created_at>now()-interval '24 hours')>=10 then raise exception 'Daily conversation limit reached.'; end if;
  insert into public.bulletin_threads(listing_id,buyer_id,seller_id,listing_title) values(p_listing,u,item.seller_id,item.title) returning id into result;
  return result;
end $$;
create or replace function bulletin_private.bulletin_guard_thread() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform bulletin_private.bulletin_pair_lock(new.buyer_id,new.seller_id);
  if bulletin_private.bulletin_pair_blocked(new.buyer_id,new.seller_id) then raise exception 'Conversation unavailable.'; end if;
  if bulletin_private.bulletin_account_restricted(new.buyer_id,'messaging') or bulletin_private.bulletin_account_restricted(new.seller_id,'messaging') then
    raise exception 'Conversation unavailable.';
  end if;
  return new;
end $$;
create or replace function bulletin_private.bulletin_guard_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare buyer uuid; seller uuid;
begin
  select t.buyer_id,t.seller_id into buyer,seller from public.bulletin_threads t where t.id=new.thread_id;
  if not found then raise exception 'Conversation unavailable.'; end if;
  perform bulletin_private.bulletin_pair_lock(buyer,seller);
  if bulletin_private.bulletin_pair_blocked(buyer,seller) then raise exception 'Conversation unavailable.'; end if;
  if exists(select 1 from public.bulletin_threads t where t.id=new.thread_id and
      (bulletin_private.bulletin_account_restricted(t.buyer_id,'messaging') or bulletin_private.bulletin_account_restricted(t.seller_id,'messaging'))) then
    raise exception 'Conversation temporarily unavailable.';
  end if;
  return new;
end $$;
create or replace function bulletin_private.bulletin_inbox(p_offset integer default 0,p_thread uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb;
begin
  if u is null then raise exception 'Sign in required.' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.last_activity desc,q.id),'[]'::jsonb) into result
  from (
    select t.id,t.listing_id,t.listing_title,t.buyer_id,t.seller_id,coalesce(latest.created_at,t.created_at) as last_activity,
      coalesce(s.muted,false) as muted,
      exists(select 1 from bulletin_private.message_blocks b where b.blocker_id=u and b.blocked_id=case when t.buyer_id=u then t.seller_id else t.buyer_id end) as blocked_by_me,
      bulletin_private.bulletin_pair_blocked(t.buyer_id,t.seller_id) as messaging_unavailable,
      (select count(*) from public.bulletin_messages m where m.thread_id=t.id and m.sender_id<>u
        and (s.last_read_at is null or (m.created_at,m.id)>(s.last_read_at,s.last_read_id))) as unread
    from public.bulletin_threads t
    left join lateral (select m.created_at from public.bulletin_messages m where m.thread_id=t.id order by m.created_at desc,m.id desc limit 1) latest on true
    left join bulletin_private.thread_state s on s.thread_id=t.id and s.user_id=u
    where u in (t.buyer_id,t.seller_id) and (p_thread is null or p_thread=t.id)
    order by last_activity desc,t.id
    offset greatest(0,least(coalesce(p_offset,0),10000)) limit 51
  ) q;
  return result;
end $$;
commit;
