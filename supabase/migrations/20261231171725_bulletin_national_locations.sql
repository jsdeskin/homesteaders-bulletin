-- Nationwide discovery and coordination; no region-specific category gate.
begin;
alter table public.bulletin_profiles drop constraint bulletin_profiles_state_check,
  add constraint bulletin_profiles_state_check check(state in ('AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','AS','GU','MP','PR','VI'));
alter table public.bulletin_listings drop constraint bulletin_listings_state_check,
  add constraint bulletin_listings_state_check check(state in ('AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','AS','GU','MP','PR','VI')),
  drop constraint bulletin_listings_postal_code_check,
  add constraint bulletin_listings_postal_code_check check(postal_code ~ '^[0-9]{5}$' and postal_code <> '00000'),
  add column time_zone text not null default 'America/Los_Angeles';
alter table public.bulletin_listings alter column time_zone drop default;
grant update(state) on public.bulletin_profiles to authenticated;
grant insert(time_zone) on public.bulletin_listings to authenticated;
alter table public.bulletin_zip_centroids
  drop constraint bulletin_zip_centroids_postal_code_check,
  drop constraint bulletin_zip_centroids_latitude_check,
  drop constraint bulletin_zip_centroids_longitude_check,
  add constraint bulletin_zip_centroids_postal_code_check check(postal_code ~ '^[0-9]{5}$' and postal_code <> '00000'),
  add constraint bulletin_zip_centroids_latitude_check check(latitude between -90 and 90),
  add constraint bulletin_zip_centroids_longitude_check check(longitude between -180 and 180);
create function bulletin_private.bulletin_location_zone(p_state text,p_zone text default null)
returns text language plpgsql immutable set search_path='' as $$
declare zones text[];
begin
  zones:=case p_state
    when 'AL' then array['America/Chicago']
    when 'AK' then array['America/Anchorage','America/Adak']
    when 'AZ' then array['America/Phoenix','America/Denver']
    when 'AR' then array['America/Chicago']
    when 'CA' then array['America/Los_Angeles']
    when 'CO' then array['America/Denver']
    when 'CT' then array['America/New_York']
    when 'DE' then array['America/New_York']
    when 'DC' then array['America/New_York']
    when 'FL' then array['America/New_York','America/Chicago']
    when 'GA' then array['America/New_York']
    when 'HI' then array['Pacific/Honolulu']
    when 'ID' then array['America/Denver','America/Los_Angeles']
    when 'IL' then array['America/Chicago']
    when 'IN' then array['America/New_York','America/Chicago']
    when 'IA' then array['America/Chicago']
    when 'KS' then array['America/Chicago','America/Denver']
    when 'KY' then array['America/New_York','America/Chicago']
    when 'LA' then array['America/Chicago']
    when 'ME' then array['America/New_York']
    when 'MD' then array['America/New_York']
    when 'MA' then array['America/New_York']
    when 'MI' then array['America/New_York','America/Chicago']
    when 'MN' then array['America/Chicago']
    when 'MS' then array['America/Chicago']
    when 'MO' then array['America/Chicago']
    when 'MT' then array['America/Denver']
    when 'NE' then array['America/Chicago','America/Denver']
    when 'NV' then array['America/Los_Angeles','America/Denver']
    when 'NH' then array['America/New_York']
    when 'NJ' then array['America/New_York']
    when 'NM' then array['America/Denver']
    when 'NY' then array['America/New_York']
    when 'NC' then array['America/New_York']
    when 'ND' then array['America/Chicago','America/Denver']
    when 'OH' then array['America/New_York']
    when 'OK' then array['America/Chicago']
    when 'OR' then array['America/Los_Angeles','America/Denver']
    when 'PA' then array['America/New_York']
    when 'RI' then array['America/New_York']
    when 'SC' then array['America/New_York']
    when 'SD' then array['America/Chicago','America/Denver']
    when 'TN' then array['America/Chicago','America/New_York']
    when 'TX' then array['America/Chicago','America/Denver']
    when 'UT' then array['America/Denver']
    when 'VT' then array['America/New_York']
    when 'VA' then array['America/New_York']
    when 'WA' then array['America/Los_Angeles']
    when 'WV' then array['America/New_York']
    when 'WI' then array['America/Chicago']
    when 'WY' then array['America/Denver']
    when 'AS' then array['Pacific/Pago_Pago']
    when 'GU' then array['Pacific/Guam']
    when 'MP' then array['Pacific/Saipan']
    when 'PR' then array['America/Puerto_Rico']
    when 'VI' then array['America/St_Thomas']

    else null end;
  if zones is null then raise exception 'Choose a US state or territory.'; end if;
  if p_zone is null or p_zone='' then return zones[1]; end if;
  if not (p_zone=any(zones)) then raise exception 'Choose the pickup area time zone.'; end if;
  return p_zone;
end $$;
revoke all on function bulletin_private.bulletin_location_zone(text,text) from public,anon,authenticated,service_role;
create or replace function bulletin_private.bulletin_prepare_listing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  today date;
  content text := lower(new.title || ' ' || new.description);
begin
  new.time_zone:=bulletin_private.bulletin_location_zone(new.state,new.time_zone);
  today:=(now() at time zone new.time_zone)::date;
  if new.seller_id is distinct from auth.uid() or not public.bulletin_identity_verified() then
    raise exception 'Verified email and phone are required.' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.seller_id::text,0));
  if (select count(*) from public.bulletin_listings l where l.seller_id=new.seller_id and l.created_at>now()-interval '24 hours') >= 5 then
    raise exception 'Daily listing limit reached.';
  end if;
  if (select count(*) from public.bulletin_listings l where l.seller_id=new.seller_id and l.status in ('pending','active') and l.expires_at>now()) >= 25 then
    raise exception 'Active listing limit reached.';
  end if;
  if exists(select 1 from public.bulletin_listings l where l.seller_id=new.seller_id and l.category=new.category
    and l.status in ('pending','active') and l.expires_at>now()
    and regexp_replace(lower(btrim(l.title)), '[^a-z0-9]+','','g')=regexp_replace(lower(btrim(new.title)), '[^a-z0-9]+','','g')) then
    raise exception 'A similar active listing already exists.';
  end if;
  if content ~ '(raw[[:space:]-]+milk|unpasteuri[sz]ed|venison|wild[[:space:]-]+game|\m(deer|elk|puppy|puppies|kitten|kittens|dog|dogs|cat|cats)\M)'
     or content ~ '(https?://|www\.)' then
    raise exception 'This listing includes a restricted product or promotional link.';
  end if;
  if new.category='meat' and content ~ '\m(steak|steaks|roasts?|ribs?|chops?|ground[[:space:]]+beef|ground[[:space:]]+pork|brisket|bacon|filet)\M' then
    raise exception 'List live animal shares, not individual cuts.';
  end if;
  if new.photo_path is not null and not exists(select 1 from storage.objects o where o.bucket_id='bulletin-photos' and o.name=new.photo_path) then
    raise exception 'An uploaded seller photo is required.';
  end if;
  new.status := 'pending';
  new.created_at := now();
  new.last_refreshed_at := now();
  new.expires_at := now()+interval '30 days';
  if new.kind='wanted' then
    if new.need_by is null or new.need_by<today or new.need_by>today+14 then raise exception 'Need-by date must be within 14 days.'; end if;
    new.expires_at := ((new.need_by+1)::timestamp at time zone new.time_zone);
  elsif new.category='meat' then
    if new.processing_date is null or new.processing_date<=today then raise exception 'Processing date must be in the future.'; end if;
    new.expires_at := least(new.expires_at,new.processing_date::timestamp at time zone new.time_zone);
  end if;
  return new;
end $$;
create or replace function bulletin_private.bulletin_edit_listing(p_id uuid,p_revision uuid,p_changes jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  item public.bulletin_listings;
  edited public.bulletin_listings;
  today date;
  content text;
  expiry timestamptz;
begin
  if u is null or not bulletin_private.bulletin_identity_verified() then
    raise exception 'Verified email and phone are required.' using errcode='42501';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'object' or pg_column_size(p_changes)>12000
    or exists(select 1 from jsonb_object_keys(p_changes) as k
      where k not in ('title','description','city','state','time_zone','postal_code','quantity','price_usd','price_unit','species','share_size',
      'processing_date','butcher_rate','butcher_flat_fee','butcher_fee_scope','photo_path',
      'lawful_attestation','own_flock_farm_pickup','pasteurized_dairy','pre_slaughter_share','livestock_breed','livestock_age','livestock_sex','livestock_purpose')) then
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
  if edited.state is distinct from item.state and not (p_changes ? 'time_zone') then edited.time_zone:=null; end if;
  edited.time_zone:=bulletin_private.bulletin_location_zone(edited.state,edited.time_zone);
  today:=(now() at time zone edited.time_zone)::date;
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
  if item.kind='wanted' then
    expiry:=least(expiry,(edited.need_by+1)::timestamp at time zone edited.time_zone);
  elsif item.kind='sale' and item.category='meat' then
    if edited.processing_date is null or edited.processing_date<=today then raise exception 'Processing date must be in the future.'; end if;
    expiry:=least(expiry,edited.processing_date::timestamp at time zone edited.time_zone);
  end if;
  update public.bulletin_listings set title=btrim(edited.title),description=btrim(edited.description),city=btrim(edited.city),
    state=edited.state,time_zone=edited.time_zone,postal_code=edited.postal_code,quantity=edited.quantity,price_usd=edited.price_usd,price_unit=edited.price_unit,
    species=edited.species,share_size=edited.share_size,processing_date=edited.processing_date,
    butcher_rate=edited.butcher_rate,butcher_flat_fee=edited.butcher_flat_fee,butcher_fee_scope=edited.butcher_fee_scope,
    photo_path=edited.photo_path,lawful_attestation=edited.lawful_attestation,own_flock_farm_pickup=edited.own_flock_farm_pickup,
    pasteurized_dairy=edited.pasteurized_dairy,pre_slaughter_share=edited.pre_slaughter_share,
    livestock_breed=edited.livestock_breed,livestock_age=edited.livestock_age,livestock_sex=edited.livestock_sex,livestock_purpose=edited.livestock_purpose,
    status='pending',expires_at=expiry,last_content_edited_at=now()
    where id=p_id;
end $$;
create or replace function bulletin_private.bulletin_guard_listing() returns trigger
language plpgsql security definer set search_path='' as $$
declare content text:=lower(new.title||' '||new.description||' '||new.city||' '||coalesce(new.livestock_breed,'')||' '||coalesce(new.livestock_age,''));
begin
  if tg_op='UPDATE' and new.status in ('sold','removed','rejected') then return new; end if;
  if tg_op='UPDATE' and (new.status,new.title,new.description,new.city,new.state,new.time_zone,new.postal_code,new.photo_path,new.price_usd,new.price_unit,new.species,new.share_size,new.processing_date,new.butcher_rate,new.butcher_flat_fee,new.butcher_fee_scope,new.lawful_attestation,new.own_flock_farm_pickup,new.pasteurized_dairy,new.pre_slaughter_share,new.livestock_breed,new.livestock_age,new.livestock_sex,new.livestock_purpose) is not distinct from
      (old.status,old.title,old.description,old.city,old.state,old.time_zone,old.postal_code,old.photo_path,old.price_usd,old.price_unit,old.species,old.share_size,old.processing_date,old.butcher_rate,old.butcher_flat_fee,old.butcher_fee_scope,old.lawful_attestation,old.own_flock_farm_pickup,old.pasteurized_dairy,old.pre_slaughter_share,old.livestock_breed,old.livestock_age,old.livestock_sex,old.livestock_purpose)
      and new.expires_at<=old.expires_at and new.quantity<=old.quantity then return new; end if;
  if bulletin_private.bulletin_account_restricted(new.seller_id,'posting') then raise exception 'Posting is restricted. Review your account notices.'; end if;
  if new.postal_code !~ '^[0-9]{5}$' or new.postal_code='00000' then raise exception 'Enter a five-digit US ZIP code.'; end if;
  if content ~* '([[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}|\m[0-9]{3}[ .()-]*[0-9]{3}[ .-]*[0-9]{4}\M)' then
    raise exception 'Keep phone numbers and email addresses out of public listings; coordinate privately.';
  end if;
  if content ~ '(raw[[:space:]_-]*((goat|cow|sheep|ewe)[[:space:]_-]*)?milk|\m(goldendoodle|goldendoodles|labradoodle|labradoodles|frenchies|chihuahua|chihuahuas|pomeranian|pomeranians|yorkie|yorkies|shih[[:space:]-]+tzu)\M)'
    or content ~ '(already[[:space:]-]+(slaughtered|butchered)|packaged[[:space:]-]+meat|processed[[:space:]-]+meat|\m(poultry|chickens?|ducks?|geese|turkeys?)[[:space:]-]+shares?\M)'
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
      next_expiry:=least(next_expiry,item.processing_date::timestamp at time zone item.time_zone);
    end if;
    if next_expiry<=now() then raise exception 'Processing deadline has passed. Create a new share listing.'; end if;
    update public.bulletin_listings set last_refreshed_at=now(),expires_at=next_expiry where id=p_id;
  else
    raise exception 'This action is not available for this listing.';
  end if;
end $$;
create or replace function bulletin_private.bulletin_change_need_by(p_id uuid,p_need_by date)
returns void language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  item public.bulletin_listings;
  today date;
  extending boolean;
begin
  if u is null or not bulletin_private.bulletin_identity_verified() then
    raise exception 'Verified email and phone are required.' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  select * into item from public.bulletin_listings where id=p_id and seller_id=u for update;
  if not found then raise exception 'Listing not found.' using errcode='42501'; end if;
  today:=(now() at time zone item.time_zone)::date;
  if p_need_by is null or p_need_by<today or p_need_by>today+14 then
    raise exception 'Choose a need-by date within the next 14 days.';
  end if;

  if item.kind<>'wanted' or item.status not in ('pending','active') or item.quantity<=0 then
    raise exception 'This request cannot be renewed.';
  end if;
  if not exists(select 1 from public.bulletin_profiles p where p.id=u and p.is_public) then
    raise exception 'Publish your seller profile before renewing.';
  end if;
  if p_need_by=item.need_by then return; end if;
  extending:=p_need_by>item.need_by;
  if extending and item.expires_at>now() and item.last_refreshed_at>now()-interval '7 days' then
    raise exception 'Extend a request at most once a week, or after it expires.';
  end if;
  if item.expires_at<=now() then
    if (select count(*) from public.bulletin_listings l
      where l.seller_id=u and l.id<>p_id and l.status in ('pending','active') and l.expires_at>now())>=25 then
      raise exception 'Active listing limit reached.';
    end if;
    if exists(select 1 from public.bulletin_listings l where l.seller_id=u and l.id<>p_id and l.category=item.category
      and l.status in ('pending','active') and l.expires_at>now()
      and regexp_replace(lower(btrim(l.title)),'[^a-z0-9]+','','g')=regexp_replace(lower(btrim(item.title)),'[^a-z0-9]+','','g')) then
      raise exception 'A similar active listing already exists.';
    end if;
  end if;
  update public.bulletin_listings set need_by=p_need_by,
    expires_at=((p_need_by+1)::timestamp at time zone item.time_zone),
    last_refreshed_at=case when extending then now() else last_refreshed_at end
  where id=p_id;
end $$;
create or replace function bulletin_private.bulletin_moderation_queue(p_filter text default 'pending') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not bulletin_private.bulletin_is_moderator() then raise exception 'Moderator access required.' using errcode='42501'; end if;
  if p_filter is null or p_filter not in ('pending','reported') then raise exception 'Invalid review queue.'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at),'[]'::jsonb) into result
  from (
    select l.id,l.content_revision,l.kind,l.category,l.title,l.description,l.city,l.state,l.time_zone,l.quantity,l.price_usd,l.price_unit,
      l.species,l.share_size,l.processing_date,l.butcher_rate,l.butcher_flat_fee,l.butcher_fee_scope,
      l.need_by,l.status,l.photo_path,l.created_at,l.expires_at,l.lawful_attestation,l.own_flock_farm_pickup,
      l.pasteurized_dairy,l.pre_slaughter_share,l.livestock_breed,l.livestock_age,l.livestock_sex,l.livestock_purpose,p.display_name,
      coalesce((select jsonb_agg(jsonb_build_object('reason',r.reason,'note',r.note,'created_at',r.created_at) order by r.created_at)
        from public.bulletin_reports r where r.listing_id=l.id and r.resolved_at is null),'[]'::jsonb) as reports
    from public.bulletin_listings l join public.bulletin_profiles p on p.id=l.seller_id
    where (p_filter='pending' and l.status='pending' and l.expires_at>now())
      or (p_filter='reported' and exists(select 1 from public.bulletin_reports r where r.listing_id=l.id and r.resolved_at is null))
    order by l.created_at,l.id limit 50
  ) q;
  return result;
end $$;
create or replace function public.bulletin_search_feed_v2(
  p_zip text default null,p_radius integer default 25,p_category text default null,p_kind text default null,
  p_query text default null,p_city text default null,p_species text default null,p_sort text default 'newest',p_offset integer default 0,p_state text default null
) returns setof jsonb language sql stable security invoker set search_path='' as $$
  with origin as (
    select z.latitude,z.longitude from public.bulletin_zip_centroids z where z.postal_code=p_zip
  ), candidates as (
    select f.*,z.latitude as approximate_lat,z.longitude as approximate_lng,
      case when p_zip is not null and z.latitude is not null and o.latitude is not null then
        3958.7613*2*asin(sqrt(least(1.0,greatest(0.0,
          power(sin(radians(z.latitude-o.latitude)/2),2)+cos(radians(o.latitude))*cos(radians(z.latitude))*power(sin(radians(z.longitude-o.longitude)/2),2)
        ))))
      end as distance_miles
    from public.bulletin_public_feed f
    left join public.bulletin_zip_centroids z on z.postal_code=f.postal_code
    left join origin o on true
    where (p_category is null or f.category=p_category)
      and (p_kind is null or f.kind=p_kind)
      and (p_species is null or f.species=p_species)
      and (p_city is null or position(lower(left(p_city,60)) in lower(f.city))>0)
      and (p_query is null or position(lower(left(p_query,100)) in lower(concat_ws(' ',f.title,f.description,f.grower,f.category,f.species,f.livestock_breed,f.livestock_age,f.livestock_sex,replace(f.livestock_purpose,'_',' '))))>0)
      and (p_state is null or f.state=p_state)
      and p_radius in (0,5,10,25,40,100,250,500,1000)
      and p_sort in ('nearest','newest')
  )
  select to_jsonb(c) from candidates c
    where p_zip is null or p_radius=0 or c.distance_miles<=p_radius or c.postal_code=p_zip
    order by case when p_zip is not null and p_sort='nearest' then c.distance_miles end asc nulls last,c.created_at desc,c.id
    offset greatest(0,least(coalesce(p_offset,0),10000)) limit 25
$$;
revoke all on function public.bulletin_search_feed_v2(text,integer,text,text,text,text,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.bulletin_search_feed_v2(text,integer,text,text,text,text,text,text,integer,text) to anon,authenticated;
create or replace function public.bulletin_search_feed(
  p_zip text default null,p_radius integer default 25,p_category text default null,p_kind text default null,
  p_query text default null,p_city text default null,p_species text default null,p_sort text default 'newest',p_offset integer default 0
) returns setof jsonb language sql stable security invoker set search_path='' as $$
  select * from public.bulletin_search_feed_v2(p_zip,p_radius,p_category,p_kind,p_query,p_city,p_species,p_sort,p_offset,null)
$$;
commit;
