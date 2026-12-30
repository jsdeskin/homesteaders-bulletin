-- Count requests only; do not persist prompts or generated drafts.
begin;
create table public.bulletin_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_day date not null,
  requests integer not null check(requests>0),
  primary key(user_id,usage_day)
);
alter table public.bulletin_ai_usage enable row level security;
revoke all on public.bulletin_ai_usage from anon,authenticated;
grant all on public.bulletin_ai_usage to service_role;
create function public.bulletin_reserve_ai_draft() returns boolean
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); today date:=(now() at time zone 'America/Los_Angeles')::date;
begin
  if u is null or not public.bulletin_identity_verified() then return false; end if;
  perform pg_advisory_xact_lock(612300003);
  if coalesce((select sum(requests) from public.bulletin_ai_usage where usage_day=today),0)>=100 then return false; end if;
  if coalesce((select requests from public.bulletin_ai_usage where usage_day=today and user_id=u),0)>=4 then return false; end if;
  insert into public.bulletin_ai_usage(user_id,usage_day,requests) values(u,today,1)
  on conflict(user_id,usage_day) do update set requests=bulletin_ai_usage.requests+1;
  return true;
end $$;
revoke all on function public.bulletin_reserve_ai_draft() from public;
grant execute on function public.bulletin_reserve_ai_draft() to authenticated;
commit;
