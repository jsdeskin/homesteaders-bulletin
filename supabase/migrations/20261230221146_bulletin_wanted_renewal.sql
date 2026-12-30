-- Owners can adjust an ISO deadline, or explicitly renew an expired ISO.
-- No new public listing, no moderation bypass, and no repeated artificial bumping.
begin;
create function bulletin_private.bulletin_change_need_by(p_id uuid,p_need_by date)
returns void language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  item public.bulletin_listings;
  today date:=(now() at time zone 'America/Los_Angeles')::date;
  extending boolean;
begin
  if u is null or not bulletin_private.bulletin_identity_verified() then
    raise exception 'Verified email and phone are required.' using errcode='42501';
  end if;
  if p_need_by is null or p_need_by<today or p_need_by>today+14 then
    raise exception 'Choose a need-by date within the next 14 days.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  select * into item from public.bulletin_listings where id=p_id and seller_id=u for update;
  if not found then raise exception 'Listing not found.' using errcode='42501'; end if;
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
    expires_at=((p_need_by+1)::timestamp at time zone 'America/Los_Angeles'),
    last_refreshed_at=case when extending then now() else last_refreshed_at end
  where id=p_id;
end $$;
create function public.bulletin_change_need_by(p_id uuid,p_need_by date)
returns void language sql security invoker set search_path='' as $$
  select bulletin_private.bulletin_change_need_by(p_id,p_need_by)
$$;
revoke all on function bulletin_private.bulletin_change_need_by(uuid,date),public.bulletin_change_need_by(uuid,date)
from public,anon,authenticated,service_role;
grant execute on function bulletin_private.bulletin_change_need_by(uuid,date),public.bulletin_change_need_by(uuid,date) to authenticated;
commit;
