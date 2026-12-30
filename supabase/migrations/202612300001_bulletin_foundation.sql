-- Additive foundation only. Do not apply to the existing production project
-- before confirming the schema, Auth providers, staging and moderation workflow.
begin;

create table public.bulletin_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 2 and 60),
  city text not null check (length(btrim(city)) between 2 and 60),
  state text not null default 'WA' check (state = 'WA'),
  payment_methods text[] not null default '{}' check (
    cardinality(payment_methods) <= 6 and payment_methods <@
      array['cash','check','venmo','zelle','paypal','arrange']::text[]
    and array_position(payment_methods, null) is null
  ),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.bulletin_profiles enable row level security;
revoke all on public.bulletin_profiles from anon, authenticated;
grant select on public.bulletin_profiles to anon, authenticated;
grant insert(id,display_name,city,state,payment_methods,is_public),
  update(display_name,city,payment_methods,is_public) on public.bulletin_profiles to authenticated;
grant all on public.bulletin_profiles to service_role;
create policy bulletin_profiles_read on public.bulletin_profiles for select
  using (is_public or id = (select auth.uid()));
create policy bulletin_profiles_insert on public.bulletin_profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy bulletin_profiles_update on public.bulletin_profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Identity verification is separate from subscription or regulatory credentials.
create function public.bulletin_identity_verified() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from auth.users u where u.id = auth.uid()
    and u.email_confirmed_at is not null and u.phone_confirmed_at is not null
    and nullif(u.email,'') is not null and nullif(u.phone,'') is not null)
$$;
revoke all on function public.bulletin_identity_verified() from public;
grant execute on function public.bulletin_identity_verified() to authenticated, service_role;
-- Public account profiles require verified identity and clean display metadata.
create function public.bulletin_prepare_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.is_public and not public.bulletin_identity_verified() then
    raise exception 'Verify email and phone before publishing your profile.';
  end if;
  if new.display_name ~* '(https?://|www\.|@|[0-9]{7,})' or new.city ~* '(https?://|www\.|@|[0-9]{5,})' then
    raise exception 'Use a public display name and city, not contact details or promotional links.';
  end if;
  return new;
end $$;
revoke all on function public.bulletin_prepare_profile() from public;
create trigger bulletin_prepare_profile before insert or update on public.bulletin_profiles
  for each row execute function public.bulletin_prepare_profile();

create table public.bulletin_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.bulletin_profiles(id) on delete cascade,
  kind text not null check (kind in ('sale','trade','free','wanted')),
  category text not null check (category in ('produce','eggs','dairy','meat','honey','baked','soap','livestock','feed')),
  title text not null check (length(btrim(title)) between 5 and 100),
  description text not null check (length(btrim(description)) between 10 and 1600),
  city text not null check (length(btrim(city)) between 2 and 60),
  state text not null default 'WA' check (state = 'WA'),
  postal_code text not null check (postal_code ~ '^(98[0-9]|99[0-4])[0-9]{2}$'),
  quantity integer not null check (quantity between 0 and 1000),
  price_usd numeric(10,2) check (price_usd is null or price_usd > 0),
  price_unit text check (price_unit in ('each','dozen','lb','jar','bale','bag','bunch','flat','gallon','lb_live','lb_hanging')),
  species text check (species in ('cattle','pig','sheep','goat','chicken','duck','goose','turkey')),
  share_size text check (share_size in ('whole','half','quarter')),
  processing_date date,
  butcher_rate numeric(8,2) check (butcher_rate is null or butcher_rate >= 0),
  butcher_flat_fee numeric(8,2) check (butcher_flat_fee is null or butcher_flat_fee >= 0),
  butcher_fee_scope text check (butcher_fee_scope in ('animal','share')),
  need_by date,
  photo_path text,
  lawful_attestation boolean not null check (lawful_attestation),
  own_flock_farm_pickup boolean not null default false,
  pasteurized_dairy boolean not null default false,
  pre_slaughter_share boolean not null default false,
  status text not null default 'pending' check (status in ('pending','active','sold','removed','rejected')),
  created_at timestamptz not null default now(),
  last_refreshed_at timestamptz not null default now(),
  expires_at timestamptz not null default now(),
  constraint bulletin_sale_price check (
    (kind = 'sale' and price_usd is not null and price_unit is not null)
    or (kind <> 'sale' and price_usd is null and price_unit is null)
  ),
  constraint bulletin_wanted_date check ((kind = 'wanted') = (need_by is not null)),
  constraint bulletin_photo_required check (kind = 'wanted' or photo_path is not null),
  constraint bulletin_photo_owner check (photo_path is null or (
    split_part(photo_path,'/',1) = seller_id::text and
    split_part(photo_path,'/',2) = id::text and
    photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
  )),
  constraint bulletin_species_category check (
    (category in ('meat','livestock') and species is not null) or
    (category not in ('meat','livestock') and species is null)
  ),
  constraint bulletin_share_policy check (
    (category = 'meat' and kind in ('sale','wanted') and species in ('cattle','pig','sheep','goat')
      and share_size is not null and (share_size <> 'quarter' or species = 'cattle')
      and (kind = 'wanted' or (price_unit in ('lb_live','lb_hanging') and processing_date is not null and pre_slaughter_share)))
    or (category <> 'meat' and share_size is null and processing_date is null
      and butcher_rate is null and butcher_flat_fee is null and butcher_fee_scope is null
      and not pre_slaughter_share and (price_unit is null or price_unit not in ('lb_live','lb_hanging')))
  ),
  constraint bulletin_fee_scope check ((butcher_flat_fee is null) = (butcher_fee_scope is null)),
  constraint bulletin_egg_policy check (
    (category = 'eggs' and kind <> 'wanted' and own_flock_farm_pickup) or
    (category <> 'eggs' or kind = 'wanted')
  ),
  constraint bulletin_dairy_policy check (
    (category = 'dairy' and kind <> 'wanted' and pasteurized_dairy) or
    (category <> 'dairy' or kind = 'wanted')
  )
);
create index bulletin_listings_public_idx on public.bulletin_listings(category, expires_at, created_at desc) where status='active';
create index bulletin_listings_owner_idx on public.bulletin_listings(seller_id, created_at desc);
alter table public.bulletin_listings enable row level security;
revoke all on public.bulletin_listings from anon, authenticated;
grant select on public.bulletin_listings to anon, authenticated;
-- Owner cannot supply status, approval, timestamps or expiry through API.
grant insert(id,seller_id,kind,category,title,description,city,state,postal_code,quantity,price_usd,price_unit,
  species,share_size,processing_date,butcher_rate,butcher_flat_fee,butcher_fee_scope,need_by,photo_path,
  lawful_attestation,own_flock_farm_pickup,pasteurized_dairy,pre_slaughter_share)
  on public.bulletin_listings to authenticated;
grant all on public.bulletin_listings to service_role;

create policy bulletin_listings_read on public.bulletin_listings for select
  using (seller_id = (select auth.uid()) or
    (status='active' and quantity>0 and expires_at>now() and
      exists(select 1 from public.bulletin_profiles p where p.id=seller_id and p.is_public)));
create policy bulletin_listings_insert on public.bulletin_listings for insert to authenticated
  with check (seller_id=(select auth.uid()) and status='pending' and quantity>0
    and (select public.bulletin_identity_verified()) and
    exists(select 1 from public.bulletin_profiles p where p.id=seller_id and p.is_public));

-- Make safety and spam checks independent of the browser. These are coarse
-- screens, not a substitute for human review, legal review or image screening.
create function public.bulletin_prepare_listing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  content text := lower(new.title || ' ' || new.description);
begin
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
    new.expires_at := ((new.need_by+1)::timestamp at time zone 'America/Los_Angeles');
  elsif new.category='meat' then
    if new.processing_date is null or new.processing_date<=today then raise exception 'Processing date must be in the future.'; end if;
    new.expires_at := least(new.expires_at,new.processing_date::timestamp at time zone 'America/Los_Angeles');
  end if;
  return new;
end $$;
revoke all on function public.bulletin_prepare_listing() from public;
create trigger bulletin_prepare_listing before insert on public.bulletin_listings
  for each row execute function public.bulletin_prepare_listing();

-- A private storage bucket. Approved photos only are readable by the public,
-- via short-lived signed URLs; pending photos remain visible only to owners.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bulletin-photos','bulletin-photos',false,2097152,array['image/webp'])
on conflict (id) do nothing;
do $$ begin
  if not exists(select 1 from storage.buckets where id='bulletin-photos' and not public
    and file_size_limit=2097152 and allowed_mime_types=array['image/webp']) then
    raise exception 'Existing bulletin photo bucket configuration must be reviewed.';
  end if;
end $$;
create policy bulletin_photos_upload on storage.objects for insert to authenticated
  with check (bucket_id='bulletin-photos' and (select public.bulletin_identity_verified())
    and split_part(name,'/',1)=(select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$');
create policy bulletin_photos_read on storage.objects for select to anon,authenticated
  using (bucket_id='bulletin-photos' and (
    split_part(name,'/',1)=(select auth.uid())::text or
    exists(select 1 from public.bulletin_listings l where l.photo_path=storage.objects.name
      and l.status='active' and l.quantity>0 and l.expires_at>now()
      and exists(select 1 from public.bulletin_profiles p where p.id=l.seller_id and p.is_public))
  ));
create policy bulletin_photos_unattached_delete on storage.objects for delete to authenticated
  using (bucket_id='bulletin-photos' and split_part(name,'/',1)=(select auth.uid())::text
    and not exists(select 1 from public.bulletin_listings l where l.photo_path=storage.objects.name));

-- Explicit management actions only. Owners never gain approval privileges.
create function public.bulletin_manage_listing(p_id uuid,p_action text,p_quantity integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item public.bulletin_listings;
  next_expiry timestamptz;
begin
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
revoke all on function public.bulletin_manage_listing(uuid,text,integer) from public;
grant execute on function public.bulletin_manage_listing(uuid,text,integer) to authenticated;

-- Manual moderator only; do not put service-role credentials in the browser.
create function public.bulletin_review_listing(p_id uuid,p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.bulletin_listings l set status=case when p_approve then 'active' else 'rejected' end
  where l.id=p_id and l.status='pending' and l.expires_at>now()
    and exists(select 1 from public.bulletin_profiles p where p.id=l.seller_id and p.is_public)
    and exists(select 1 from auth.users u where u.id=l.seller_id and u.email_confirmed_at is not null and u.phone_confirmed_at is not null);
  if not found then raise exception 'Listing is not eligible for review.'; end if;
end $$;
revoke all on function public.bulletin_review_listing(uuid,boolean) from public,anon,authenticated;
grant execute on function public.bulletin_review_listing(uuid,boolean) to service_role;

create view public.bulletin_public_feed with (security_invoker=true) as
select l.id,l.seller_id,l.title,l.description,l.kind,l.category,l.city,l.state,l.quantity,
  l.price_usd,l.price_unit,l.species,l.share_size,l.processing_date,l.butcher_rate,l.butcher_flat_fee,l.butcher_fee_scope,
  l.need_by,l.photo_path,l.created_at,l.expires_at,p.display_name as grower,p.payment_methods
from public.bulletin_listings l join public.bulletin_profiles p on p.id=l.seller_id
where l.status='active' and l.quantity>0 and l.expires_at>now() and p.is_public;
grant select on public.bulletin_public_feed to anon,authenticated;
commit;
