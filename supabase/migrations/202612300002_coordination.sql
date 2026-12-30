-- Additive buyer-seller coordination; no settlement or payment data.
begin;
create table public.bulletin_saved (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.bulletin_listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,listing_id)
);
alter table public.bulletin_saved enable row level security;
revoke all on public.bulletin_saved from anon,authenticated;
grant select,delete on public.bulletin_saved to authenticated;
grant insert(user_id,listing_id) on public.bulletin_saved to authenticated;
grant all on public.bulletin_saved to service_role;
create policy bulletin_saved_read on public.bulletin_saved for select to authenticated using(user_id=(select auth.uid()));
create policy bulletin_saved_delete on public.bulletin_saved for delete to authenticated using(user_id=(select auth.uid()));
create policy bulletin_saved_insert on public.bulletin_saved for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.bulletin_public_feed f where f.id=listing_id));

create table public.bulletin_threads (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.bulletin_listings(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  listing_title text not null,
  created_at timestamptz not null default now(),
  unique(listing_id,buyer_id),
  check(buyer_id<>seller_id)
);
alter table public.bulletin_threads enable row level security;
revoke all on public.bulletin_threads from anon,authenticated;
grant select on public.bulletin_threads to authenticated;
grant all on public.bulletin_threads to service_role;
create policy bulletin_threads_read on public.bulletin_threads for select to authenticated
  using((select auth.uid()) in (buyer_id,seller_id));

create table public.bulletin_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.bulletin_threads(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(length(btrim(body)) between 1 and 1500),
  created_at timestamptz not null default now()
);
create index bulletin_messages_thread_idx on public.bulletin_messages(thread_id,created_at);
create index bulletin_messages_sender_idx on public.bulletin_messages(sender_id,created_at);
alter table public.bulletin_messages enable row level security;
revoke all on public.bulletin_messages from anon,authenticated;
grant select on public.bulletin_messages to authenticated;
grant all on public.bulletin_messages to service_role;
create policy bulletin_messages_read on public.bulletin_messages for select to authenticated
  using(exists(select 1 from public.bulletin_threads t where t.id=thread_id and (select auth.uid()) in (t.buyer_id,t.seller_id)));

create function public.bulletin_start_thread(p_listing uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); item public.bulletin_public_feed; result uuid;
begin
  if u is null or not public.bulletin_identity_verified() then raise exception 'Verify email and phone before messaging.'; end if;
  select * into item from public.bulletin_public_feed where id=p_listing;
  if not found or u=item.seller_id then raise exception 'Listing unavailable for messaging.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,1));
  select id into result from public.bulletin_threads where listing_id=p_listing and buyer_id=u;
  if found then return result; end if;
  if (select count(*) from public.bulletin_threads where buyer_id=u and created_at>now()-interval '24 hours')>=10 then raise exception 'Daily conversation limit reached.'; end if;
  insert into public.bulletin_threads(listing_id,buyer_id,seller_id,listing_title) values(p_listing,u,item.seller_id,item.title) returning id into result;
  return result;
end $$;
revoke all on function public.bulletin_start_thread(uuid) from public;
grant execute on function public.bulletin_start_thread(uuid) to authenticated;

create function public.bulletin_send_message(p_thread uuid,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); result uuid;
begin
  if u is null or not public.bulletin_identity_verified() or not exists(select 1 from public.bulletin_threads where id=p_thread and u in(buyer_id,seller_id)) then
    raise exception 'Conversation unavailable.' using errcode='42501';
  end if;
  if p_body is null or length(btrim(p_body)) not between 1 and 1500 then raise exception 'Message must be 1 to 1,500 characters.'; end if;
  if p_body ~* '(https?://|www\.)' then raise exception 'Links are disabled in messages to reduce spam.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,2));
  if (select count(*) from public.bulletin_messages where sender_id=u and created_at>now()-interval '1 hour')>=30 then raise exception 'Hourly message limit reached.'; end if;
  insert into public.bulletin_messages(thread_id,sender_id,body) values(p_thread,u,btrim(p_body)) returning id into result;
  return result;
end $$;
revoke all on function public.bulletin_send_message(uuid,text) from public;
grant execute on function public.bulletin_send_message(uuid,text) to authenticated;

create table public.bulletin_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.bulletin_listings(id) on delete cascade,
  reason text not null check(reason in ('prohibited','spam','misleading','other')),
  note text not null default '' check(length(note)<=500),
  created_at timestamptz not null default now(),
  unique(reporter_id,listing_id)
);
alter table public.bulletin_reports enable row level security;
revoke all on public.bulletin_reports from anon,authenticated;
grant all on public.bulletin_reports to service_role;
create function public.bulletin_report_listing(p_listing uuid,p_reason text,p_note text default '') returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
  if u is null or not public.bulletin_identity_verified() or not exists(select 1 from public.bulletin_public_feed where id=p_listing) then raise exception 'Sign in to report an active listing.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,3));
  if (select count(*) from public.bulletin_reports where reporter_id=u and created_at>now()-interval '24 hours')>=10 then raise exception 'Daily report limit reached.'; end if;
  insert into public.bulletin_reports(reporter_id,listing_id,reason,note) values(u,p_listing,p_reason,coalesce(p_note,'')) on conflict(reporter_id,listing_id) do nothing;
end $$;
revoke all on function public.bulletin_report_listing(uuid,text,text) from public;
grant execute on function public.bulletin_report_listing(uuid,text,text) to authenticated;
commit;
