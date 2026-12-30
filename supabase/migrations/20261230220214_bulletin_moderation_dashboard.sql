-- Moderators are independently provisioned by trusted administrators.
-- No public profile field, user metadata or browser secret confers this role.
begin;
create table bulletin_private.moderators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create table bulletin_private.moderation_audit (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid references auth.users(id) on delete set null,
  listing_id uuid references public.bulletin_listings(id) on delete set null,
  action text not null check(action in ('approve','reject','remove','dismiss_reports')),
  reason text not null check(length(reason) between 3 and 500),
  before_status text not null,
  after_status text not null,
  created_at timestamptz not null default now()
);
create index moderation_audit_listing_idx on bulletin_private.moderation_audit(listing_id);
create index moderation_audit_moderator_idx on bulletin_private.moderation_audit(moderator_id);
alter table bulletin_private.moderators enable row level security;
alter table bulletin_private.moderation_audit enable row level security;
revoke all on bulletin_private.moderators,bulletin_private.moderation_audit from public,anon,authenticated,service_role;
grant all on bulletin_private.moderators,bulletin_private.moderation_audit to service_role;
create policy moderators_service_only on bulletin_private.moderators for all to service_role using(true) with check(true);
create policy moderation_audit_service_only on bulletin_private.moderation_audit for all to service_role using(true) with check(true);
alter table public.bulletin_reports add column resolved_at timestamptz;
create index bulletin_reports_unresolved_idx on public.bulletin_reports(listing_id) where resolved_at is null;

create function bulletin_private.bulletin_is_moderator() returns boolean
language sql stable security definer set search_path='' as $$
  select bulletin_private.bulletin_identity_verified() and exists(
    select 1 from bulletin_private.moderators m where m.user_id=auth.uid() and m.enabled)
$$;
create function bulletin_private.bulletin_moderation_queue(p_filter text default 'pending') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not bulletin_private.bulletin_is_moderator() then raise exception 'Moderator access required.' using errcode='42501'; end if;
  if p_filter is null or p_filter not in ('pending','reported') then raise exception 'Invalid review queue.'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at),'[]'::jsonb) into result
  from (
    select l.id,l.kind,l.category,l.title,l.description,l.city,l.quantity,l.price_usd,l.price_unit,
      l.species,l.share_size,l.processing_date,l.butcher_rate,l.butcher_flat_fee,l.butcher_fee_scope,
      l.need_by,l.status,l.photo_path,l.created_at,l.expires_at,l.lawful_attestation,l.own_flock_farm_pickup,
      l.pasteurized_dairy,l.pre_slaughter_share,p.display_name,
      coalesce((select jsonb_agg(jsonb_build_object('reason',r.reason,'note',r.note,'created_at',r.created_at) order by r.created_at)
        from public.bulletin_reports r where r.listing_id=l.id and r.resolved_at is null),'[]'::jsonb) as reports
    from public.bulletin_listings l join public.bulletin_profiles p on p.id=l.seller_id
    where (p_filter='pending' and l.status='pending' and l.expires_at>now())
      or (p_filter='reported' and exists(select 1 from public.bulletin_reports r where r.listing_id=l.id and r.resolved_at is null))
    order by l.created_at,l.id limit 50
  ) q;
  return result;
end $$;

create function bulletin_private.bulletin_moderate_listing(p_id uuid,p_action text,p_reason text default '') returns void
language plpgsql security definer set search_path='' as $$
declare item public.bulletin_listings; next_status text; reason_text text:=btrim(coalesce(p_reason,''));
begin
  if not bulletin_private.bulletin_is_moderator() then raise exception 'Moderator access required.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('approve','reject','remove','dismiss_reports') then raise exception 'Invalid moderation action.'; end if;
  if p_action='approve' and reason_text='' then reason_text:='Reviewed'; end if;
  if length(reason_text) not between 3 and 500 then raise exception 'Enter a review reason (3–500 characters).'; end if;
  select * into item from public.bulletin_listings where id=p_id for update;
  if not found then raise exception 'Listing no longer exists.'; end if;
  next_status:=item.status;
  if p_action='approve' then
    perform bulletin_private.bulletin_review_listing(p_id,true);
    next_status:='active';
  elsif p_action='reject' and item.status='pending' then
    next_status:='rejected';
    update public.bulletin_listings set status=next_status where id=p_id;
  elsif p_action='remove' and item.status='active' then
    next_status:='removed';
    update public.bulletin_listings set status=next_status where id=p_id;
  elsif p_action='dismiss_reports' and exists(select 1 from public.bulletin_reports r where r.listing_id=p_id and r.resolved_at is null) then
    null;
  else raise exception 'This review action is no longer available.';
  end if;
  if p_action in ('reject','remove','dismiss_reports') then
    update public.bulletin_reports set resolved_at=now() where listing_id=p_id and resolved_at is null;
  end if;
  insert into bulletin_private.moderation_audit(moderator_id,listing_id,action,reason,before_status,after_status)
    values(auth.uid(),p_id,p_action,reason_text,item.status,next_status);
end $$;

create function bulletin_private.bulletin_can_review_photo(p_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select bulletin_private.bulletin_is_moderator() and exists(
    select 1 from public.bulletin_listings l where l.photo_path=p_name
      and ((l.status='pending' and l.expires_at>now()) or exists(
        select 1 from public.bulletin_reports r where r.listing_id=l.id and r.resolved_at is null)))
$$;
create policy bulletin_photos_moderator_read on storage.objects for select to authenticated
using(bucket_id='bulletin-photos' and bulletin_private.bulletin_can_review_photo(name));

create function bulletin_private.bulletin_moderation_history() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not bulletin_private.bulletin_is_moderator() then raise exception 'Moderator access required.' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]'::jsonb) into result
  from (select a.id,a.listing_id,l.title,a.action,a.reason,a.before_status,a.after_status,a.created_at
    from bulletin_private.moderation_audit a left join public.bulletin_listings l on l.id=a.listing_id
    order by a.created_at desc,a.id limit 50) q;
  return result;
end $$;

create function public.bulletin_is_moderator() returns boolean
language sql stable security invoker set search_path='' as $$select bulletin_private.bulletin_is_moderator()$$;
create function public.bulletin_moderation_queue(p_filter text default 'pending') returns jsonb
language sql stable security invoker set search_path='' as $$select bulletin_private.bulletin_moderation_queue(p_filter)$$;
create function public.bulletin_moderate_listing(p_id uuid,p_action text,p_reason text default '') returns void
language sql security invoker set search_path='' as $$select bulletin_private.bulletin_moderate_listing(p_id,p_action,p_reason)$$;
create function public.bulletin_moderation_history() returns jsonb
language sql stable security invoker set search_path='' as $$select bulletin_private.bulletin_moderation_history()$$;
revoke all on function bulletin_private.bulletin_is_moderator(),bulletin_private.bulletin_moderation_queue(text),
  bulletin_private.bulletin_moderate_listing(uuid,text,text),bulletin_private.bulletin_can_review_photo(text),
  bulletin_private.bulletin_moderation_history(),public.bulletin_is_moderator(),public.bulletin_moderation_queue(text),
  public.bulletin_moderate_listing(uuid,text,text),public.bulletin_moderation_history()
from public,anon,authenticated,service_role;
grant execute on function bulletin_private.bulletin_is_moderator(),bulletin_private.bulletin_moderation_queue(text),
  bulletin_private.bulletin_moderate_listing(uuid,text,text),bulletin_private.bulletin_can_review_photo(text),
  bulletin_private.bulletin_moderation_history(),public.bulletin_is_moderator(),public.bulletin_moderation_queue(text),
  public.bulletin_moderate_listing(uuid,text,text),public.bulletin_moderation_history()
to authenticated;
commit;
