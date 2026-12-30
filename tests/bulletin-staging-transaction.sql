-- Run ONLY against the new, empty staging Supabase project as postgres.
-- This verifies actual Supabase RLS and grants with rollback-only synthetic
-- records. It does NOT send real email/SMS, create login credentials, upload
-- image bytes, or exercise browser/API delivery. No fixtures persist.
begin;
do $qa$
declare
  seller uuid := gen_random_uuid();
  buyer uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  moderator uuid := gen_random_uuid();
  listing_id uuid := gen_random_uuid();
  wanted_id uuid := gen_random_uuid();
  picture text;
  conversation uuid;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  i integer;
begin
  if exists(select 1 from auth.users) or exists(select 1 from public.bulletin_listings) then
    raise exception 'QA guard: staging must be empty.';
  end if;
  if exists(select 1 from pg_proc p join pg_namespace n on p.pronamespace=n.oid
    where n.nspname='public' and p.proname like 'bulletin_%'
    and (p.prosecdef or has_function_privilege('anon',p.oid,'execute'))) then
    raise exception 'QA: privileged or guest-callable RPC in public schema';
  end if;
  if not exists(select 1 from storage.buckets where id='bulletin-photos' and not public and file_size_limit=2097152) then
    raise exception 'QA: expected private photo bucket';
  end if;
  picture:=seller::text||'/'||listing_id::text||'/'||gen_random_uuid()::text||'.webp';
  insert into auth.users(id,email,phone,email_confirmed_at,phone_confirmed_at,created_at,updated_at)
  values(seller,'qa-seller@example.test','+12065550101',now(),now(),now(),now()),
    (buyer,'qa-buyer@example.test','+12065550102',now(),now(),now(),now()),
    (outsider,'qa-unverified@example.test',null,now(),null,now(),now()),
    (moderator,'qa-moderator@example.test','+12065550103',now(),now(),now(),now());
  insert into bulletin_private.moderators(user_id) values(moderator);
  perform set_config('request.jwt.claim.sub',seller::text,true);
  execute 'set local role authenticated';
  if not public.bulletin_identity_verified() then raise exception 'QA: seller verification failed'; end if;
  insert into public.bulletin_profiles(id,display_name,city,is_public) values(seller,'QA Farm','Entiat',true);
  insert into storage.objects(bucket_id,name) values('bulletin-photos',picture);
  insert into public.bulletin_listings(id,seller_id,kind,category,title,description,city,postal_code,quantity,price_usd,price_unit,photo_path,lawful_attestation,own_flock_farm_pickup)
  values(listing_id,seller,'sale','eggs','QA Farm eggs','Farm pickup only','Entiat','98822',3,6,'dozen',picture,true,true);
  if (select status from public.bulletin_listings where id=listing_id)<>'pending' then raise exception 'QA: listing bypassed moderation'; end if;
  if exists(select 1 from public.bulletin_public_feed where id=listing_id) then raise exception 'QA: pending leak'; end if;
  begin
    perform public.bulletin_review_listing(listing_id,true);
    raise exception 'QA: owner could approve listing';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.bulletin_listings set status='active' where id=listing_id;
    raise exception 'QA: owner could change moderation status';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.bulletin_listings(seller_id,kind,category,title,description,city,postal_code,quantity,need_by,lawful_attestation)
      values(seller,'wanted','dairy','Raw milk request','Looking for raw milk','Entiat','98822',1,today+1,true);
    raise exception 'QA: raw milk allowed';
  exception when raise_exception then
    if sqlerrm not like '%restricted product%' then raise; end if;
  end;
  begin
    insert into public.bulletin_listings(seller_id,kind,category,title,description,city,postal_code,quantity,need_by,lawful_attestation)
      values(seller,'wanted','livestock','Dog for adoption','Looking for puppies','Entiat','98822',1,today+1,true);
    raise exception 'QA: puppy request allowed';
  exception when raise_exception then
    if sqlerrm not like '%restricted product%' then raise; end if;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  execute 'set local role authenticated';
  if public.bulletin_identity_verified() then raise exception 'QA: unverified identity passed'; end if;
  if exists(select 1 from public.bulletin_listings where id=listing_id) then raise exception 'QA: outsider sees pending listing'; end if;
  if exists(select 1 from storage.objects where name=picture) then raise exception 'QA: outsider sees pending photo'; end if;
  begin
    insert into public.bulletin_profiles(id,display_name,city,is_public) values(outsider,'QA Unverified','Entiat',true);
    raise exception 'QA: unverified profile published';
  exception when raise_exception then
    if sqlerrm not like '%Verify email and phone%' then raise; end if;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub','',true);
  execute 'set local role anon';
  if exists(select 1 from public.bulletin_public_feed where id=listing_id) then raise exception 'QA: guest sees pending listing'; end if;
  if exists(select 1 from storage.objects where name=picture) then raise exception 'QA: guest sees pending photo'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',seller::text,true);
  execute 'set local role authenticated';
  if public.bulletin_is_moderator() then raise exception 'QA: seller is moderator'; end if;
  begin
    perform public.bulletin_moderation_queue('pending');
    raise exception 'QA: seller sees moderation queue';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bulletin_moderate_listing(listing_id,'approve','Untrusted review');
    raise exception 'QA: seller can approve';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into bulletin_private.moderators(user_id) values(seller);
    raise exception 'QA: seller can assign role';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',moderator::text,true);
  execute 'set local role authenticated';
  if not public.bulletin_is_moderator() then raise exception 'QA: moderator role missing'; end if;
  if jsonb_array_length(public.bulletin_moderation_queue('pending'))<>1 then raise exception 'QA: queue incorrect'; end if;
  if not exists(select 1 from storage.objects where name=picture) then raise exception 'QA: moderator cannot review photo'; end if;
  perform public.bulletin_moderate_listing(listing_id,'approve','QA reviewed');
  if jsonb_array_length(public.bulletin_moderation_history())<>1 then raise exception 'QA: audit missing'; end if;
  execute 'reset role';
  execute 'set local role anon';
  if not exists(select 1 from public.bulletin_public_feed where id=listing_id) then raise exception 'QA: guest cannot see approved listing'; end if;
  if not exists(select 1 from storage.objects where name=picture) then raise exception 'QA: guest cannot see approved photo metadata'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',buyer::text,true);
  execute 'set local role authenticated';
  insert into public.bulletin_saved(user_id,listing_id) values(buyer,listing_id);
  conversation:=public.bulletin_start_thread(listing_id);
  perform public.bulletin_send_message(conversation,'Is pickup available?');
  perform public.bulletin_report_listing(listing_id,'other','QA report');
  for i in 1..4 loop
    if not public.bulletin_reserve_ai_draft() then raise exception 'QA: expected draft allowance'; end if;
  end loop;
  if public.bulletin_reserve_ai_draft() then raise exception 'QA: AI quota bypass'; end if;
  begin
    perform public.bulletin_send_message(conversation,'Visit https://spam.example');
    raise exception 'QA: spam link allowed';
  exception when raise_exception then
    if sqlerrm not like '%Links are disabled%' then raise; end if;
  end;
  begin
    perform count(*) from public.bulletin_reports;
    raise exception 'QA: ordinary account can read reports';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',moderator::text,true);
  execute 'set local role authenticated';
  if jsonb_array_length(public.bulletin_moderation_queue('reported'))<>1 then raise exception 'QA: report queue incorrect'; end if;
  if public.bulletin_moderation_queue('reported')->0->'reports'->0 ? 'reporter_id' then raise exception 'QA: reporter ID exposed'; end if;
  perform public.bulletin_moderate_listing(listing_id,'dismiss_reports','No violation found');
  if jsonb_array_length(public.bulletin_moderation_queue('reported'))<>0 then raise exception 'QA: report not resolved'; end if;
  if jsonb_array_length(public.bulletin_moderation_history())<>2 then raise exception 'QA: resolution not audited'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  execute 'set local role authenticated';
  if exists(select 1 from public.bulletin_messages where thread_id=conversation) then raise exception 'QA: private conversation leaked'; end if;
  if exists(select 1 from public.bulletin_saved where user_id=buyer) then raise exception 'QA: saved items leaked'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',seller::text,true);
  execute 'set local role authenticated';
  if not exists(select 1 from public.bulletin_messages where thread_id=conversation) then raise exception 'QA: participant cannot read message'; end if;
  perform public.bulletin_send_message(conversation,'Yes, at the farm.');
  begin
    perform public.bulletin_manage_listing(listing_id,'refresh');
    raise exception 'QA: immediate refresh permitted';
  exception when raise_exception then
    if sqlerrm <> 'This action is not available for this listing.' then raise; end if;
  end;
  insert into public.bulletin_listings(id,seller_id,kind,category,title,description,city,postal_code,quantity,need_by,lawful_attestation)
    values(wanted_id,seller,'wanted','produce','QA wanted carrots','Searching for carrots','Entiat','98822',1,today+2,true);
  if (select expires_at from public.bulletin_listings where id=wanted_id) is distinct from ((today+3)::timestamp at time zone 'America/Los_Angeles') then raise exception 'QA: wanted expiry incorrect'; end if;
  begin
    insert into public.bulletin_listings(seller_id,kind,category,title,description,city,postal_code,quantity,need_by,lawful_attestation)
      values(seller,'wanted','produce','QA wanted carrots','Duplicate carrot request','Entiat','98822',1,today+2,true);
    raise exception 'QA: duplicate allowed';
  exception when raise_exception then
    if sqlerrm not like '%similar active listing%' then raise; end if;
  end;
  begin
    perform public.bulletin_change_need_by(wanted_id,today+15);
    raise exception 'QA: invalid request date allowed';
  exception when raise_exception then
    if sqlerrm not like '%within the next 14 days%' then raise; end if;
  end;
  begin
    perform public.bulletin_change_need_by(wanted_id,today+3);
    raise exception 'QA: immediate date extension allowed';
  exception when raise_exception then
    if sqlerrm not like '%once a week%' then raise; end if;
  end;
  perform public.bulletin_change_need_by(wanted_id,today+1);
  if (select expires_at from public.bulletin_listings where id=wanted_id) is distinct from ((today+2)::timestamp at time zone 'America/Los_Angeles') then raise exception 'QA: shortened expiry incorrect'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub',buyer::text,true);
  execute 'set local role authenticated';
  begin
    perform public.bulletin_change_need_by(wanted_id,today);
    raise exception 'QA: non-owner changed deadline';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';
  update public.bulletin_listings set need_by=today-1,expires_at=now()-interval '1 hour' where id=wanted_id;
  perform set_config('request.jwt.claim.sub',seller::text,true);
  execute 'set local role authenticated';
  perform public.bulletin_change_need_by(wanted_id,today+10);
  if (select expires_at from public.bulletin_listings where id=wanted_id) is distinct from ((today+11)::timestamp at time zone 'America/Los_Angeles') then raise exception 'QA: renewed expiry incorrect'; end if;
  if (select status from public.bulletin_listings where id=wanted_id)<>'pending' then raise exception 'QA: renewal bypassed moderation'; end if;
  perform public.bulletin_manage_listing(wanted_id,'sold');
  begin
    perform public.bulletin_change_need_by(wanted_id,today+1);
    raise exception 'QA: fulfilled request renewed';
  exception when raise_exception then
    if sqlerrm <> 'This request cannot be renewed.' then raise; end if;
  end;
  perform public.bulletin_manage_listing(listing_id,'quantity',2);
  if (select quantity from public.bulletin_listings where id=listing_id)<>2 then raise exception 'QA: quantity update failed'; end if;
  perform public.bulletin_manage_listing(listing_id,'sold');
  execute 'reset role';
  perform set_config('request.jwt.claim.sub','',true);
  execute 'set local role anon';
  if exists(select 1 from public.bulletin_public_feed where id=listing_id) then raise exception 'QA: sold item still public'; end if;
  if exists(select 1 from storage.objects where name=picture) then raise exception 'QA: sold photo still readable'; end if;
  execute 'reset role';
end
$qa$;
rollback;
select 'PASS: hosted Supabase RLS, verification flags, moderation, photo access, saved items, messages, reports, restrictions, quotas, inventory, and expiry; rolled back' as result;
