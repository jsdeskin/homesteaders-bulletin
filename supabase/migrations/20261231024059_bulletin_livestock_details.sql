-- Optional livestock attributes, with no claims about health, genetics or fair eligibility.
begin;
alter table public.bulletin_listings add column livestock_breed text check(livestock_breed is null or length(btrim(livestock_breed)) between 1 and 80);
alter table public.bulletin_listings add column livestock_age text check(livestock_age is null or length(btrim(livestock_age)) between 1 and 60);
alter table public.bulletin_listings add column livestock_sex text check(livestock_sex is null or livestock_sex in ('male','female','mixed','unknown'));
alter table public.bulletin_listings add column livestock_purpose text check(livestock_purpose is null or livestock_purpose in ('breeding','feeder','fair_project','other'));
alter table public.bulletin_listings add constraint bulletin_livestock_fields check(category='livestock' or
  (livestock_breed is null and livestock_age is null and livestock_sex is null and livestock_purpose is null));
grant insert(livestock_breed,livestock_age,livestock_sex,livestock_purpose) on public.bulletin_listings to authenticated;
create or replace function bulletin_private.bulletin_edit_listing(p_id uuid,p_revision uuid,p_changes jsonb) returns void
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
    livestock_breed=edited.livestock_breed,livestock_age=edited.livestock_age,livestock_sex=edited.livestock_sex,livestock_purpose=edited.livestock_purpose,
    status='pending',expires_at=expiry,last_content_edited_at=now()
    where id=p_id;
end $$;
create or replace function bulletin_private.bulletin_guard_listing() returns trigger
language plpgsql security definer set search_path='' as $$
declare content text:=lower(new.title||' '||new.description||' '||new.city||' '||coalesce(new.livestock_breed,'')||' '||coalesce(new.livestock_age,''));
begin
  if tg_op='UPDATE' and new.status in ('sold','removed','rejected') then return new; end if;
  if tg_op='UPDATE' and (new.status,new.title,new.description,new.city,new.postal_code,new.photo_path,new.price_usd,new.price_unit,new.species,new.share_size,new.processing_date,new.butcher_rate,new.butcher_flat_fee,new.butcher_fee_scope,new.lawful_attestation,new.own_flock_farm_pickup,new.pasteurized_dairy,new.pre_slaughter_share,new.livestock_breed,new.livestock_age,new.livestock_sex,new.livestock_purpose) is not distinct from
      (old.status,old.title,old.description,old.city,old.postal_code,old.photo_path,old.price_usd,old.price_unit,old.species,old.share_size,old.processing_date,old.butcher_rate,old.butcher_flat_fee,old.butcher_fee_scope,old.lawful_attestation,old.own_flock_farm_pickup,old.pasteurized_dairy,old.pre_slaughter_share,old.livestock_breed,old.livestock_age,old.livestock_sex,old.livestock_purpose)
      and new.expires_at<=old.expires_at and new.quantity<=old.quantity then return new; end if;
  if bulletin_private.bulletin_account_restricted(new.seller_id,'posting') then raise exception 'Posting is restricted. Review your account notices.'; end if;
  if not exists(select 1 from public.bulletin_zip_centroids z where z.postal_code=new.postal_code) then raise exception 'Use a Washington pickup-area ZIP code, not a PO box.'; end if;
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

create or replace view public.bulletin_public_feed with(security_invoker=true) as
select l.id,l.seller_id,l.title,l.description,l.kind,l.category,l.city,l.state,l.quantity,
  l.price_usd,l.price_unit,l.species,l.share_size,l.processing_date,l.butcher_rate,l.butcher_flat_fee,l.butcher_fee_scope,
  l.need_by,l.photo_path,l.created_at,l.expires_at,p.display_name as grower,p.payment_methods,l.postal_code,l.livestock_breed,l.livestock_age,l.livestock_sex,l.livestock_purpose
from public.bulletin_listings l join public.bulletin_profiles p on p.id=l.seller_id
where l.status='active' and l.quantity>0 and l.expires_at>now() and p.is_public;
create or replace function public.bulletin_search_feed(
  p_zip text default null,p_radius integer default 25,p_category text default null,p_kind text default null,
  p_query text default null,p_city text default null,p_species text default null,p_sort text default 'newest',p_offset integer default 0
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
      and (p_zip is null or exists(select 1 from origin))
      and p_radius in (5,10,25,40)
      and p_sort in ('nearest','newest')
  )
  select to_jsonb(c) from candidates c
    where p_zip is null or c.distance_miles<=p_radius
    order by case when p_zip is not null and p_sort='nearest' then c.distance_miles end asc nulls last,c.created_at desc,c.id
    offset greatest(0,least(coalesce(p_offset,0),10000)) limit 25
$$;
commit;
