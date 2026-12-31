-- Priority category product details and a reversible pause of Dairy.
begin;
alter table public.bulletin_listings add column food_kind text, add column food_notes text;
alter table public.bulletin_listings add constraint bulletin_food_kind_check check (
    food_kind is null or
    (category='eggs' and food_kind in ('chicken_eggs','duck_eggs','quail_eggs','goose_eggs','turkey_eggs','mixed_eggs','other_eggs')) or
    (category='baked' and food_kind in ('bread','rolls','cookies','cakes','pies','pastries','other_baked'))
);
alter table public.bulletin_listings add constraint bulletin_food_notes_check check (food_notes is null or (category in ('eggs','baked') and length(food_notes)<=300));
grant insert(food_kind,food_notes) on public.bulletin_listings to authenticated;
alter table public.bulletin_listings drop constraint bulletin_listings_price_unit_check;
alter table public.bulletin_listings add constraint bulletin_listings_price_unit_check check (price_unit in ('each','dozen','lb','jar','bale','bag','bunch','flat','gallon','lb_live','lb_hanging','head','half_dozen','loaf','pack'));
alter table public.bulletin_listings drop constraint bulletin_listings_livestock_sex_check;
alter table public.bulletin_listings add constraint bulletin_listings_livestock_sex_check check (livestock_sex is null or livestock_sex in ('male','female','mixed','unknown') or (species='pig' and livestock_sex in ('barrow','gilt','boar','sow')));
alter policy bulletin_listings_read on public.bulletin_listings using (
  seller_id=(select auth.uid()) or
  (category<>'dairy' and status='active' and quantity>0 and expires_at>now() and exists(select 1 from public.bulletin_profiles p where p.id=seller_id and p.is_public))
);
alter policy bulletin_listings_insert on public.bulletin_listings with check (
  category<>'dairy' and seller_id=(select auth.uid()) and status='pending' and quantity>0 and
  (select public.bulletin_identity_verified()) and exists(select 1 from public.bulletin_profiles p where p.id=seller_id and p.is_public)
);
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
      'lawful_attestation','own_flock_farm_pickup','pasteurized_dairy','pre_slaughter_share','livestock_breed','livestock_age','livestock_sex','livestock_purpose','production_traits','food_kind','food_notes')) then
    raise exception 'Only listing content can be edited.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  select * into item from public.bulletin_listings where id=p_id and seller_id=u for update;
  if not found then raise exception 'Listing not found.' using errcode='42501'; end if;
  if item.category='dairy' then raise exception 'Dairy listings are paused for now.'; end if;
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
    food_kind=edited.food_kind,food_notes=edited.food_notes,production_traits=edited.production_traits,status='pending',expires_at=expiry,last_content_edited_at=now()
    where id=p_id;
end $$;
create or replace function bulletin_private.bulletin_guard_listing() returns trigger
language plpgsql security definer set search_path='' as $$
declare content text:=lower(new.title||' '||new.description||' '||new.city||' '||coalesce(new.livestock_breed,'')||' '||coalesce(new.livestock_age,'')||' '||coalesce(new.food_notes,''));
begin
  if new.category='dairy' and (tg_op='INSERT' or new.status in ('active','pending')) then raise exception 'Dairy listings are paused for now.'; end if;
  if tg_op='UPDATE' and new.status in ('sold','removed','rejected') then return new; end if;
  if tg_op='UPDATE' and (new.status,new.title,new.description,new.city,new.state,new.time_zone,new.postal_code,new.photo_path,new.price_usd,new.price_unit,new.species,new.share_size,new.processing_date,new.butcher_rate,new.butcher_flat_fee,new.butcher_fee_scope,new.lawful_attestation,new.own_flock_farm_pickup,new.pasteurized_dairy,new.pre_slaughter_share,new.livestock_breed,new.livestock_age,new.livestock_sex,new.livestock_purpose,new.production_traits,new.food_kind,new.food_notes) is not distinct from
      (old.status,old.title,old.description,old.city,old.state,old.time_zone,old.postal_code,old.photo_path,old.price_usd,old.price_unit,old.species,old.share_size,old.processing_date,old.butcher_rate,old.butcher_flat_fee,old.butcher_fee_scope,old.lawful_attestation,old.own_flock_farm_pickup,old.pasteurized_dairy,old.pre_slaughter_share,old.livestock_breed,old.livestock_age,old.livestock_sex,old.livestock_purpose,old.production_traits,old.food_kind,old.food_notes)
      and new.expires_at<=old.expires_at and new.quantity<=old.quantity then return new; end if;
  if bulletin_private.bulletin_account_restricted(new.seller_id,'posting') then raise exception 'Posting is restricted. Review your account notices.'; end if;
  if new.postal_code !~ '^[0-9]{5}$' or new.postal_code='00000' then raise exception 'Enter a five-digit US ZIP code.'; end if;
  if coalesce(new.food_notes,'') ~* '(https?://|www\.|\m(deer|elk|puppy|puppies|kitten|kittens|dog|dogs|cat|cats|venison)\M|wild[[:space:]-]+game|unpasteuri[sz]ed)' then raise exception 'Remove restricted products and links from the product details.'; end if;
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
    select l.id,l.content_revision,l.kind,l.category,l.title,l.description,l.city,l.state,l.time_zone,l.quantity,l.price_usd,l.price_unit,
      l.species,l.share_size,l.processing_date,l.butcher_rate,l.butcher_flat_fee,l.butcher_fee_scope,
      l.need_by,l.status,l.photo_path,l.created_at,l.expires_at,l.lawful_attestation,l.own_flock_farm_pickup,
      l.pasteurized_dairy,l.pre_slaughter_share,l.livestock_breed,l.livestock_age,l.livestock_sex,l.livestock_purpose,l.production_traits,l.food_kind,l.food_notes,p.display_name,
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
  l.need_by,l.photo_path,l.created_at,l.expires_at,p.display_name as grower,p.payment_methods,l.postal_code,l.livestock_breed,l.livestock_age,l.livestock_sex,l.livestock_purpose,l.production_traits,l.food_kind,l.food_notes
from public.bulletin_listings l join public.bulletin_profiles p on p.id=l.seller_id
where l.category<>'dairy' and l.status='active' and l.quantity>0 and l.expires_at>now() and p.is_public;
create or replace function public.bulletin_search_feed_v4(
  p_zip text default null,p_radius integer default 25,p_category text default null,p_kind text default null,
  p_query text default null,p_city text default null,p_species text default null,p_sort text default 'newest',p_offset integer default 0,p_state text default null,p_traits text[] default null,p_share_size text default null,p_purpose text default null,p_food_kind text default null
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
      and (p_query is null or position(lower(left(p_query,100)) in lower(concat_ws(' ',f.title,f.description,f.grower,f.category,f.species,f.livestock_breed,f.livestock_age,f.livestock_sex,replace(f.livestock_purpose,'_',' '),replace(f.food_kind,'_',' '),f.food_notes)))>0)
      and (p_state is null or f.state=p_state)
      and (p_traits is null or f.production_traits @> p_traits)
      and (p_share_size is null or f.share_size=p_share_size)
      and (p_purpose is null or f.livestock_purpose=p_purpose)
      and (p_food_kind is null or f.food_kind=p_food_kind)
      and p_radius in (0,5,10,25,40,100,250,500,1000)
      and p_sort in ('nearest','newest')
  )
  select to_jsonb(c) from candidates c
    where p_zip is null or p_radius=0 or c.distance_miles<=p_radius or c.postal_code=p_zip
    order by case when p_zip is not null and p_sort='nearest' then c.distance_miles end asc nulls last,c.created_at desc,c.id
    offset greatest(0,least(coalesce(p_offset,0),10000)) limit 25
$$;
revoke all on function public.bulletin_search_feed_v4(text,integer,text,text,text,text,text,text,integer,text,text[],text,text,text) from public,anon,authenticated;
grant execute on function public.bulletin_search_feed_v4(text,integer,text,text,text,text,text,text,integer,text,text[],text,text,text) to anon,authenticated;
commit;
