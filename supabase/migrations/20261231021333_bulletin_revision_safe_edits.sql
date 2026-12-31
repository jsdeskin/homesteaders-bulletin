-- Owner edits preserve listing identity and expiry, and always require another review.
-- Optimistic revision checks prevent approving stale moderation cards or overwriting newer edits.
begin;
alter table public.bulletin_listings add column content_revision uuid not null default gen_random_uuid();
alter table public.bulletin_listings add column last_content_edited_at timestamptz;
create function bulletin_private.bulletin_bump_listing_revision() returns trigger
language plpgsql set search_path='' as $$
begin
  new.content_revision:=gen_random_uuid();
  return new;
end $$;
revoke all on function bulletin_private.bulletin_bump_listing_revision() from public,anon,authenticated,service_role;
create trigger bulletin_bump_listing_revision before update on public.bulletin_listings
for each row execute function bulletin_private.bulletin_bump_listing_revision();

create function bulletin_private.bulletin_edit_listing(p_id uuid,p_revision uuid,p_changes jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  item public.bulletin_listings;
  edited public.bulletin_listings;
  today date:=(now() at time zone 'America/Los_Angeles')::date;
  content text;
  expiry timestamptz;
begin
  if u is null or not bulletin_private.bulletin_identity_verified() then
    raise exception 'Verified email and phone are required.' using errcode='42501';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'object' or pg_column_size(p_changes)>12000
    or exists(select 1 from jsonb_object_keys(p_changes) as k
      where k not in ('title','description','city','postal_code','quantity','price_usd','price_unit','species','share_size',
      'processing_date','butcher_rate','butcher_flat_fee','butcher_fee_scope','photo_path',
      'lawful_attestation','own_flock_farm_pickup','pasteurized_dairy','pre_slaughter_share')) then
    raise exception 'Only listing content can be edited.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  select * into item from public.bulletin_listings where id=p_id and seller_id=u for update;
  if not found then raise exception 'Listing not found.' using errcode='42501'; end if;
  if p_revision is distinct from item.content_revision then raise exception 'Listing has changed. Reopen the editor.'; end if;
  if item.status not in ('active','pending','rejected') or item.expires_at<=now() or item.quantity<=0 then
    raise exception 'This listing is closed or expired. Renew an eligible listing first.';
  end if;
  if item.last_content_edited_at>now()-interval '2 minutes' then raise exception 'Please wait two minutes between edits.'; end if;
  if not exists(select 1 from public.bulletin_profiles p where p.id=u and p.is_public) then
    raise exception 'Publish your seller profile before editing.';
  end if;
  if (select count(*) from public.bulletin_listings l where l.seller_id=u and l.id<>p_id and l.status in ('pending','active') and l.expires_at>now())>=25 then
    raise exception 'Active listing limit reached.';
  end if;
  edited:=jsonb_populate_record(item,p_changes);
  if edited.quantity is null or edited.quantity<1 then raise exception 'Enter an available quantity.'; end if;
  if edited.lawful_attestation is distinct from true then raise exception 'Confirm the listing rules.'; end if;
  if exists(select 1 from public.bulletin_listings l where l.seller_id=u and l.id<>p_id and l.category=item.category
    and l.status in ('pending','active') and l.expires_at>now()
    and regexp_replace(lower(btrim(l.title)), '[^a-z0-9]+','','g')=regexp_replace(lower(btrim(edited.title)), '[^a-z0-9]+','','g')) then
    raise exception 'A similar active listing already exists.';
  end if;
  content:=lower(edited.title||' '||edited.description);
  if content ~ '(raw[[:space:]-]+milk|unpasteuri[sz]ed|venison|wild[[:space:]-]+game|\m(deer|elk|puppy|puppies|kitten|kittens|dog|dogs|cat|cats)\M)'
     or content ~ '(https?://|www\.)' then raise exception 'This listing includes a restricted product or promotional link.'; end if;
  if item.category='meat' and content ~ '\m(steak|steaks|roasts?|ribs?|chops?|ground[[:space:]]+beef|ground[[:space:]]+pork|brisket|bacon|filet)\M' then
    raise exception 'List live animal shares, not individual cuts.';
  end if;
  if edited.photo_path is not null and not exists(select 1 from storage.objects o where o.bucket_id='bulletin-photos' and o.name=edited.photo_path) then
    raise exception 'An uploaded seller photo is required.';
  end if;
  expiry:=item.expires_at;
  if item.kind='sale' and item.category='meat' then
    if edited.processing_date is null or edited.processing_date<=today then raise exception 'Processing date must be in the future.'; end if;
    expiry:=least(expiry,edited.processing_date::timestamp at time zone 'America/Los_Angeles');
  end if;
  update public.bulletin_listings set title=btrim(edited.title),description=btrim(edited.description),city=btrim(edited.city),
    postal_code=edited.postal_code,quantity=edited.quantity,price_usd=edited.price_usd,price_unit=edited.price_unit,
    species=edited.species,share_size=edited.share_size,processing_date=edited.processing_date,
    butcher_rate=edited.butcher_rate,butcher_flat_fee=edited.butcher_flat_fee,butcher_fee_scope=edited.butcher_fee_scope,
    photo_path=edited.photo_path,lawful_attestation=edited.lawful_attestation,own_flock_farm_pickup=edited.own_flock_farm_pickup,
    pasteurized_dairy=edited.pasteurized_dairy,pre_slaughter_share=edited.pre_slaughter_share,
    status='pending',expires_at=expiry,last_content_edited_at=now()
    where id=p_id;
end $$;
create function public.bulletin_edit_listing(p_id uuid,p_revision uuid,p_changes jsonb) returns void
language sql security invoker set search_path='' as $$select bulletin_private.bulletin_edit_listing(p_id,p_revision,p_changes)$$;
revoke all on function bulletin_private.bulletin_edit_listing(uuid,uuid,jsonb),public.bulletin_edit_listing(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function bulletin_private.bulletin_edit_listing(uuid,uuid,jsonb),public.bulletin_edit_listing(uuid,uuid,jsonb) to authenticated;

-- Force the moderator to review the exact current revision. Older clients fail closed.
revoke all on function public.bulletin_moderate_listing(uuid,text,text),bulletin_private.bulletin_moderate_listing(uuid,text,text)
from public,anon,authenticated,service_role;
create function bulletin_private.bulletin_moderate_listing_versioned(p_id uuid,p_revision uuid,p_action text,p_reason text default '') returns void
language plpgsql security definer set search_path='' as $$
declare current_revision uuid;
begin
  if not bulletin_private.bulletin_is_moderator() then raise exception 'Moderator access required.' using errcode='42501'; end if;
  select content_revision into current_revision from public.bulletin_listings where id=p_id for update;
  if not found or current_revision is distinct from p_revision then raise exception 'Listing changed. Refresh and review the latest version.'; end if;
  perform bulletin_private.bulletin_moderate_listing(p_id,p_action,p_reason);
end $$;
create function public.bulletin_moderate_listing_versioned(p_id uuid,p_revision uuid,p_action text,p_reason text default '') returns void
language sql security invoker set search_path='' as $$select bulletin_private.bulletin_moderate_listing_versioned(p_id,p_revision,p_action,p_reason)$$;
revoke all on function bulletin_private.bulletin_moderate_listing_versioned(uuid,uuid,text,text),public.bulletin_moderate_listing_versioned(uuid,uuid,text,text)
from public,anon,authenticated,service_role;
grant execute on function bulletin_private.bulletin_moderate_listing_versioned(uuid,uuid,text,text),public.bulletin_moderate_listing_versioned(uuid,uuid,text,text) to authenticated;
create or replace function bulletin_private.bulletin_moderation_queue(p_filter text default 'pending') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not bulletin_private.bulletin_is_moderator() then raise exception 'Moderator access required.' using errcode='42501'; end if;
  if p_filter is null or p_filter not in ('pending','reported') then raise exception 'Invalid review queue.'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at),'[]'::jsonb) into result
  from (
    select l.id,l.content_revision,l.kind,l.category,l.title,l.description,l.city,l.quantity,l.price_usd,l.price_unit,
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

commit;
