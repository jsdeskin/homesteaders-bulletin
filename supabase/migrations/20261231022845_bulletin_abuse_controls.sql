-- Human-reviewed account actions. No automatic punishment from reports or keywords.
begin;
create table bulletin_private.account_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  moderator_id uuid references auth.users(id) on delete set null,
  listing_id uuid references public.bulletin_listings(id) on delete set null,
  action text not null check(action in ('warn','restrict','suspend')),
  reason text not null check(length(btrim(reason)) between 5 and 500),
  created_at timestamptz not null default now(),
  ends_at timestamptz,
  lifted_at timestamptz,
  appeal text check(appeal is null or length(btrim(appeal)) between 20 and 1000),
  appealed_at timestamptz,
  appeal_decision text check(appeal_decision is null or appeal_decision in ('uphold','lift')),
  decision_note text check(decision_note is null or length(btrim(decision_note)) between 5 and 500),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  check((action='warn')=(ends_at is null))
);
alter table bulletin_private.account_actions enable row level security;
revoke all on bulletin_private.account_actions from public,anon,authenticated,service_role;
grant all on bulletin_private.account_actions to service_role;
create policy account_actions_service_only on bulletin_private.account_actions for all to service_role using(true) with check(true);
create index bulletin_account_actions_user_idx on bulletin_private.account_actions(user_id,created_at desc);
create index bulletin_account_actions_appeals_idx on bulletin_private.account_actions(appealed_at) where appeal is not null and appeal_decision is null;

create function bulletin_private.bulletin_account_restricted(p_user uuid,p_scope text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from bulletin_private.account_actions a where a.user_id=p_user and a.lifted_at is null
    and a.ends_at>now() and (a.action='suspend' or (p_scope='posting' and a.action='restrict')))
$$;
revoke all on function bulletin_private.bulletin_account_restricted(uuid,text) from public,anon,authenticated,service_role;

-- Restrictions and duplicate/region/contact screens apply on the database, even through direct API attempts.
create function bulletin_private.bulletin_guard_listing() returns trigger
language plpgsql security definer set search_path='' as $$
declare content text:=lower(new.title||' '||new.description||' '||new.city);
begin
  if tg_op='UPDATE' and new.status in ('sold','removed','rejected') then return new; end if;
  if tg_op='UPDATE' and (new.status,new.title,new.description,new.city,new.postal_code,new.photo_path,new.price_usd,new.price_unit,new.species,new.share_size,new.processing_date,new.butcher_rate,new.butcher_flat_fee,new.butcher_fee_scope,new.lawful_attestation,new.own_flock_farm_pickup,new.pasteurized_dairy,new.pre_slaughter_share) is not distinct from
      (old.status,old.title,old.description,old.city,old.postal_code,old.photo_path,old.price_usd,old.price_unit,old.species,old.share_size,old.processing_date,old.butcher_rate,old.butcher_flat_fee,old.butcher_fee_scope,old.lawful_attestation,old.own_flock_farm_pickup,old.pasteurized_dairy,old.pre_slaughter_share)
      and new.expires_at<=old.expires_at and new.quantity<=old.quantity then return new; end if;
  if bulletin_private.bulletin_account_restricted(new.seller_id,'posting') then raise exception 'Posting is restricted. Review your account notices.'; end if;
  if not exists(select 1 from public.bulletin_zip_centroids z where z.postal_code=new.postal_code) then raise exception 'Use a Washington pickup-area ZIP code, not a PO box.'; end if;
  if content ~* '([[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}|\m[0-9]{3}[ .()-]*[0-9]{3}[ .-]*[0-9]{4}\M)' then
    raise exception 'Keep phone numbers and email addresses out of public listings; coordinate privately.';
  end if;
  if content ~ '(raw[[:space:]_-]*(goat[[:space:]_-]*|cow[[:space:]_-]*)?milk|\m(goldendoodle|goldendoodles|labradoodle|labradoodles|frenchies|chihuahua|chihuahuas|pomeranian|pomeranians|yorkie|yorkies|shih[[:space:]-]+tzu)\M)'
    or content ~ '\m(steaks?|ribeye|sirloin|ground[[:space:]]+(beef|pork)|pork[[:space:]]+chops?|beef[[:space:]]+brisket)\M' then
    raise exception 'Restricted products cannot be listed under another category. Use eligible live agricultural livestock or animal shares only.';
  end if;
  if exists(select 1 from public.bulletin_listings l where l.seller_id=new.seller_id and l.id<>new.id and l.category=new.category
    and l.status in ('pending','active') and l.expires_at>now() and l.postal_code=new.postal_code
    and length(regexp_replace(lower(btrim(new.description)),'[^a-z0-9]+','','g'))>=30
    and regexp_replace(lower(btrim(l.description)),'[^a-z0-9]+','','g')=regexp_replace(lower(btrim(new.description)),'[^a-z0-9]+','','g')) then
    raise exception 'A similar active listing already exists. Combine related inventory into one listing.';
  end if;
  return new;
end $$;
revoke all on function bulletin_private.bulletin_guard_listing() from public,anon,authenticated,service_role;
create trigger bulletin_guard_listing before insert or update on public.bulletin_listings
for each row execute function bulletin_private.bulletin_guard_listing();

create function bulletin_private.bulletin_guard_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.is_public and bulletin_private.bulletin_account_restricted(new.id,'messaging') then
    raise exception 'Account temporarily suspended. Review your account notices.';
  end if;
  return new;
end $$;
revoke all on function bulletin_private.bulletin_guard_profile() from public,anon,authenticated,service_role;
create trigger bulletin_guard_profile before insert or update on public.bulletin_profiles
for each row execute function bulletin_private.bulletin_guard_profile();

create function bulletin_private.bulletin_guard_thread() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if bulletin_private.bulletin_account_restricted(new.buyer_id,'messaging') or bulletin_private.bulletin_account_restricted(new.seller_id,'messaging') then
    raise exception 'Conversation unavailable.';
  end if;
  return new;
end $$;
create function bulletin_private.bulletin_guard_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.bulletin_threads t where t.id=new.thread_id and
      (bulletin_private.bulletin_account_restricted(t.buyer_id,'messaging') or bulletin_private.bulletin_account_restricted(t.seller_id,'messaging'))) then
    raise exception 'Conversation temporarily unavailable.';
  end if;
  return new;
end $$;
revoke all on function bulletin_private.bulletin_guard_thread(),bulletin_private.bulletin_guard_message() from public,anon,authenticated,service_role;
create trigger bulletin_guard_thread before insert on public.bulletin_threads for each row execute function bulletin_private.bulletin_guard_thread();
create trigger bulletin_guard_message before insert on public.bulletin_messages for each row execute function bulletin_private.bulletin_guard_message();

create function bulletin_private.bulletin_photo_upload_allowed() returns boolean
language sql stable security definer set search_path='' as $$
  select bulletin_private.bulletin_identity_verified() and not bulletin_private.bulletin_account_restricted(auth.uid(),'posting')
$$;
revoke all on function bulletin_private.bulletin_photo_upload_allowed() from public,anon,authenticated,service_role;
grant execute on function bulletin_private.bulletin_photo_upload_allowed() to authenticated;
alter policy bulletin_photos_upload on storage.objects with check
  (bucket_id='bulletin-photos' and (select bulletin_private.bulletin_photo_upload_allowed())
   and split_part(name,'/',1)=(select auth.uid())::text and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$');

-- Moderator actions require the exact reviewed listing revision and are logged.
create function bulletin_private.bulletin_account_action(p_id uuid,p_revision uuid,p_action text,p_days integer,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); seller uuid; item public.bulletin_listings; reason_text text:=btrim(coalesce(p_reason,''));
begin
  if not bulletin_private.bulletin_is_moderator() then raise exception 'Moderator access required.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('warn','restrict','suspend') or length(reason_text) not between 5 and 500
     or (p_action<>'warn' and (p_days is null or p_days not in (1,7,30))) then raise exception 'Choose a valid account action, duration and explanation.'; end if;
  select seller_id into seller from public.bulletin_listings where id=p_id;
  if seller is null or seller=u or exists(select 1 from bulletin_private.moderators m where m.user_id=seller and m.enabled) then
    raise exception 'This account cannot be moderated here.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(seller::text,0));
  select * into item from public.bulletin_listings where id=p_id for update;
  if not found or item.content_revision is distinct from p_revision then raise exception 'Listing changed. Refresh and review it again.'; end if;
  insert into bulletin_private.account_actions(user_id,moderator_id,listing_id,action,reason,ends_at)
    values(seller,u,p_id,p_action,reason_text,case when p_action='warn' then null else now()+make_interval(days=>p_days) end);
  if p_action='suspend' then
    update public.bulletin_listings set status='rejected' where seller_id=seller and status in ('active','pending');
    update public.bulletin_profiles set is_public=false where id=seller and is_public;
  end if;
end $$;

create function bulletin_private.bulletin_my_account_actions() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in required.' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by created_at desc),'[]'::jsonb) into result
    from (select a.id,a.action,a.reason,a.created_at,a.ends_at,a.lifted_at,a.appeal,a.appealed_at,a.appeal_decision,a.decision_note,
      coalesce(a.ends_at>now() and a.lifted_at is null,false) as active,
      (a.appeal is null and a.created_at>now()-interval '30 days') as can_appeal
      from bulletin_private.account_actions a where a.user_id=auth.uid() order by a.created_at desc limit 20) q;
  return result;
end $$;
create function bulletin_private.bulletin_appeal_action(p_id uuid,p_appeal text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_appeal is null or length(btrim(p_appeal)) not between 20 and 1000 then raise exception 'Explain your appeal in 20–1,000 characters.'; end if;
  update bulletin_private.account_actions set appeal=btrim(p_appeal),appealed_at=now()
    where id=p_id and user_id=auth.uid() and appeal is null and created_at>now()-interval '30 days';
  if not found then raise exception 'This action cannot be appealed.' using errcode='42501'; end if;
end $$;
create function bulletin_private.bulletin_account_appeals() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not bulletin_private.bulletin_is_moderator() then raise exception 'Moderator access required.' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by appealed_at),'[]'::jsonb) into result
    from (select a.id,a.action,a.reason,a.created_at,a.ends_at,a.appeal,a.appealed_at,p.display_name
    from bulletin_private.account_actions a left join public.bulletin_profiles p on p.id=a.user_id
    where a.appeal is not null and a.appeal_decision is null order by a.appealed_at limit 50) q;
  return result;
end $$;
create function bulletin_private.bulletin_resolve_appeal(p_id uuid,p_decision text,p_note text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not bulletin_private.bulletin_is_moderator() then raise exception 'Moderator access required.' using errcode='42501'; end if;
  if p_decision is null or p_decision not in ('lift','uphold') or length(btrim(coalesce(p_note,''))) not between 5 and 500 then raise exception 'Enter a decision and explanation.'; end if;
  update bulletin_private.account_actions set appeal_decision=p_decision,decision_note=btrim(p_note),decided_at=now(),decided_by=auth.uid(),
    lifted_at=case when p_decision='lift' then now() else lifted_at end
    where id=p_id and user_id<>auth.uid() and appeal is not null and appeal_decision is null;
  if not found then raise exception 'Appeal no longer available.'; end if;
end $$;

create function public.bulletin_account_action(p_id uuid,p_revision uuid,p_action text,p_days integer,p_reason text) returns void
language sql security invoker set search_path='' as $$select bulletin_private.bulletin_account_action(p_id,p_revision,p_action,p_days,p_reason)$$;
create function public.bulletin_my_account_actions() returns jsonb
language sql stable security invoker set search_path='' as $$select bulletin_private.bulletin_my_account_actions()$$;
create function public.bulletin_appeal_action(p_id uuid,p_appeal text) returns void
language sql security invoker set search_path='' as $$select bulletin_private.bulletin_appeal_action(p_id,p_appeal)$$;
create function public.bulletin_account_appeals() returns jsonb
language sql stable security invoker set search_path='' as $$select bulletin_private.bulletin_account_appeals()$$;
create function public.bulletin_resolve_appeal(p_id uuid,p_decision text,p_note text) returns void
language sql security invoker set search_path='' as $$select bulletin_private.bulletin_resolve_appeal(p_id,p_decision,p_note)$$;
revoke all on function bulletin_private.bulletin_account_action(uuid,uuid,text,integer,text),public.bulletin_account_action(uuid,uuid,text,integer,text),
bulletin_private.bulletin_my_account_actions(),public.bulletin_my_account_actions(),bulletin_private.bulletin_appeal_action(uuid,text),public.bulletin_appeal_action(uuid,text),
bulletin_private.bulletin_account_appeals(),public.bulletin_account_appeals(),bulletin_private.bulletin_resolve_appeal(uuid,text,text),public.bulletin_resolve_appeal(uuid,text,text)
from public,anon,authenticated,service_role;
grant execute on function bulletin_private.bulletin_account_action(uuid,uuid,text,integer,text),public.bulletin_account_action(uuid,uuid,text,integer,text),
bulletin_private.bulletin_my_account_actions(),public.bulletin_my_account_actions(),bulletin_private.bulletin_appeal_action(uuid,text),public.bulletin_appeal_action(uuid,text),
bulletin_private.bulletin_account_appeals(),public.bulletin_account_appeals(),bulletin_private.bulletin_resolve_appeal(uuid,text,text),public.bulletin_resolve_appeal(uuid,text,text)
to authenticated;
create or replace function bulletin_private.bulletin_manage_listing(p_id uuid,p_action text,p_quantity integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item public.bulletin_listings;
  next_expiry timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  select * into item from public.bulletin_listings where id=p_id and seller_id=auth.uid() for update;
  if not found then raise exception 'Listing not found.' using errcode='42501'; end if;
  if p_action='remove' then
    update public.bulletin_listings set status='removed' where id=p_id;
  elsif p_action='sold' and item.status in ('active','pending') then
    update public.bulletin_listings set status='sold',quantity=0 where id=p_id;
  elsif p_action='quantity' and item.status in ('active','pending') and item.kind<>'wanted'
    and p_quantity between 0 and item.quantity then
    update public.bulletin_listings set quantity=p_quantity,status=case when p_quantity=0 then 'sold' else status end where id=p_id;
  elsif p_action='refresh' and item.status='active' and item.kind<>'wanted' and item.quantity>0
    and (item.expires_at<=now() or item.last_refreshed_at<=now()-interval '7 days')
    and public.bulletin_identity_verified() then
    if not exists(select 1 from public.bulletin_profiles p where p.id=item.seller_id and p.is_public) then raise exception 'Publish your profile before refreshing.'; end if;
    if (select count(*) from public.bulletin_listings l where l.seller_id=item.seller_id and l.id<>item.id and l.status in ('pending','active') and l.expires_at>now())>=25 then raise exception 'Active listing limit reached.'; end if;
    if exists(select 1 from public.bulletin_listings l where l.seller_id=item.seller_id and l.id<>item.id and l.category=item.category and l.status in ('pending','active') and l.expires_at>now() and regexp_replace(lower(btrim(l.title)),'[^a-z0-9]+','','g')=regexp_replace(lower(btrim(item.title)),'[^a-z0-9]+','','g')) then raise exception 'A similar active listing already exists.'; end if;
    next_expiry:=now()+interval '30 days';
    if item.category='meat' then
      next_expiry:=least(next_expiry,item.processing_date::timestamp at time zone 'America/Los_Angeles');
    end if;
    if next_expiry<=now() then raise exception 'Processing deadline has passed. Create a new share listing.'; end if;
    update public.bulletin_listings set last_refreshed_at=now(),expires_at=next_expiry where id=p_id;
  else
    raise exception 'This action is not available for this listing.';
  end if;
end $$;
create or replace function bulletin_private.bulletin_reserve_ai_draft() returns boolean
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); today date:=(now() at time zone 'America/Los_Angeles')::date;
begin
  if u is null or not public.bulletin_identity_verified() or bulletin_private.bulletin_account_restricted(u,'posting') then return false; end if;
  perform pg_advisory_xact_lock(612300003);
  if coalesce((select sum(requests) from public.bulletin_ai_usage where usage_day=today),0)>=100 then return false; end if;
  if coalesce((select requests from public.bulletin_ai_usage where usage_day=today and user_id=u),0)>=4 then return false; end if;
  insert into public.bulletin_ai_usage(user_id,usage_day,requests) values(u,today,1)
  on conflict(user_id,usage_day) do update set requests=bulletin_ai_usage.requests+1;
  return true;
end $$;
commit;
