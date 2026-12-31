-- Per-participant inbox watermarks and mute preferences. No messages or notifications are sent automatically.
begin;
create table bulletin_private.thread_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id uuid not null references public.bulletin_threads(id) on delete cascade,
  last_read_at timestamptz,
  last_read_id uuid,
  muted boolean not null default false,
  primary key(user_id,thread_id),
  check((last_read_at is null)=(last_read_id is null))
);
alter table bulletin_private.thread_state enable row level security;
revoke all on bulletin_private.thread_state from public,anon,authenticated,service_role;
grant all on bulletin_private.thread_state to service_role;
create policy thread_state_service_only on bulletin_private.thread_state for all to service_role using(true) with check(true);
create index bulletin_thread_state_thread_idx on bulletin_private.thread_state(thread_id);
create index bulletin_messages_thread_latest_idx on public.bulletin_messages(thread_id,created_at desc,id desc);

create function bulletin_private.bulletin_inbox(p_offset integer default 0,p_thread uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb;
begin
  if u is null then raise exception 'Sign in required.' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.last_activity desc,q.id),'[]'::jsonb) into result
  from (
    select t.id,t.listing_id,t.listing_title,t.buyer_id,t.seller_id,coalesce(latest.created_at,t.created_at) as last_activity,
      coalesce(s.muted,false) as muted,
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

create function bulletin_private.bulletin_mark_thread_read(p_thread uuid,p_message uuid) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); mark timestamptz;
begin
  if u is null or not exists(select 1 from public.bulletin_threads t where t.id=p_thread and u in(t.buyer_id,t.seller_id)) then
    raise exception 'Conversation unavailable.' using errcode='42501';
  end if;
  select created_at into mark from public.bulletin_messages where id=p_message and thread_id=p_thread;
  if not found then raise exception 'Message unavailable.' using errcode='42501'; end if;
  insert into bulletin_private.thread_state(user_id,thread_id,last_read_at,last_read_id) values(u,p_thread,mark,p_message)
  on conflict(user_id,thread_id) do update set last_read_at=excluded.last_read_at,last_read_id=excluded.last_read_id
  where bulletin_private.thread_state.last_read_at is null or (excluded.last_read_at,excluded.last_read_id)>(bulletin_private.thread_state.last_read_at,bulletin_private.thread_state.last_read_id);
end $$;
create function bulletin_private.bulletin_mute_thread(p_thread uuid,p_muted boolean) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
  if u is null or p_muted is null or not exists(select 1 from public.bulletin_threads t where t.id=p_thread and u in(t.buyer_id,t.seller_id)) then
    raise exception 'Conversation unavailable.' using errcode='42501';
  end if;
  insert into bulletin_private.thread_state(user_id,thread_id,muted) values(u,p_thread,p_muted)
  on conflict(user_id,thread_id) do update set muted=excluded.muted;
end $$;

create function public.bulletin_inbox(p_offset integer default 0,p_thread uuid default null) returns jsonb
language sql stable security invoker set search_path='' as $$select bulletin_private.bulletin_inbox(p_offset,p_thread)$$;
create function public.bulletin_mark_thread_read(p_thread uuid,p_message uuid) returns void
language sql security invoker set search_path='' as $$select bulletin_private.bulletin_mark_thread_read(p_thread,p_message)$$;
create function public.bulletin_mute_thread(p_thread uuid,p_muted boolean) returns void
language sql security invoker set search_path='' as $$select bulletin_private.bulletin_mute_thread(p_thread,p_muted)$$;
revoke all on function bulletin_private.bulletin_inbox(integer,uuid),public.bulletin_inbox(integer,uuid),
bulletin_private.bulletin_mark_thread_read(uuid,uuid),public.bulletin_mark_thread_read(uuid,uuid),
bulletin_private.bulletin_mute_thread(uuid,boolean),public.bulletin_mute_thread(uuid,boolean)
from public,anon,authenticated,service_role;
grant execute on function bulletin_private.bulletin_inbox(integer,uuid),public.bulletin_inbox(integer,uuid),
bulletin_private.bulletin_mark_thread_read(uuid,uuid),public.bulletin_mark_thread_read(uuid,uuid),
bulletin_private.bulletin_mute_thread(uuid,boolean),public.bulletin_mute_thread(uuid,boolean)
to authenticated;
commit;
