-- Hosted Supabase may add direct default grants in addition to PUBLIC grants.
-- Keep privileged implementations out of exposed schemas and expose only
-- explicitly authorized SECURITY INVOKER wrappers.
begin;
create schema bulletin_private;
revoke all on schema bulletin_private from public, anon, authenticated, service_role;
grant usage on schema bulletin_private to authenticated, service_role;

alter function public.bulletin_identity_verified() set schema bulletin_private;
alter function public.bulletin_manage_listing(uuid,text,integer) set schema bulletin_private;
alter function public.bulletin_prepare_listing() set schema bulletin_private;
alter function public.bulletin_prepare_profile() set schema bulletin_private;
alter function public.bulletin_report_listing(uuid,text,text) set schema bulletin_private;
alter function public.bulletin_reserve_ai_draft() set schema bulletin_private;
alter function public.bulletin_review_listing(uuid,boolean) set schema bulletin_private;
alter function public.bulletin_send_message(uuid,text) set schema bulletin_private;
alter function public.bulletin_start_thread(uuid) set schema bulletin_private;

revoke all on all functions in schema bulletin_private from public, anon, authenticated, service_role;
grant execute on function bulletin_private.bulletin_identity_verified() to authenticated, service_role;
grant execute on function bulletin_private.bulletin_manage_listing(uuid,text,integer) to authenticated;
grant execute on function bulletin_private.bulletin_report_listing(uuid,text,text) to authenticated;
grant execute on function bulletin_private.bulletin_reserve_ai_draft() to authenticated;
grant execute on function bulletin_private.bulletin_review_listing(uuid,boolean) to service_role;
grant execute on function bulletin_private.bulletin_send_message(uuid,text) to authenticated;
grant execute on function bulletin_private.bulletin_start_thread(uuid) to authenticated;

-- Existing policies and triggers retain OID references after the move.
-- The wrappers preserve the browser RPC contracts. Each implementation
-- still checks the caller identity and authorization itself.
create function public.bulletin_identity_verified() returns boolean
language sql stable security invoker set search_path='' as $$
  select bulletin_private.bulletin_identity_verified()
$$;
create function public.bulletin_manage_listing(p_id uuid,p_action text,p_quantity integer default null) returns void
language sql security invoker set search_path='' as $$
  select bulletin_private.bulletin_manage_listing(p_id,p_action,p_quantity)
$$;
create function public.bulletin_report_listing(p_listing uuid,p_reason text,p_note text default '') returns void
language sql security invoker set search_path='' as $$
  select bulletin_private.bulletin_report_listing(p_listing,p_reason,p_note)
$$;
create function public.bulletin_reserve_ai_draft() returns boolean
language sql security invoker set search_path='' as $$
  select bulletin_private.bulletin_reserve_ai_draft()
$$;
create function public.bulletin_review_listing(p_id uuid,p_approve boolean) returns void
language sql security invoker set search_path='' as $$
  select bulletin_private.bulletin_review_listing(p_id,p_approve)
$$;
create function public.bulletin_send_message(p_thread uuid,p_body text) returns uuid
language sql security invoker set search_path='' as $$
  select bulletin_private.bulletin_send_message(p_thread,p_body)
$$;
create function public.bulletin_start_thread(p_listing uuid) returns uuid
language sql security invoker set search_path='' as $$
  select bulletin_private.bulletin_start_thread(p_listing)
$$;

revoke all on function public.bulletin_identity_verified(),public.bulletin_manage_listing(uuid,text,integer),
  public.bulletin_report_listing(uuid,text,text),public.bulletin_reserve_ai_draft(),public.bulletin_review_listing(uuid,boolean),
  public.bulletin_send_message(uuid,text),public.bulletin_start_thread(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.bulletin_identity_verified() to authenticated, service_role;
grant execute on function public.bulletin_manage_listing(uuid,text,integer),
  public.bulletin_report_listing(uuid,text,text),public.bulletin_reserve_ai_draft(),
  public.bulletin_send_message(uuid,text),public.bulletin_start_thread(uuid) to authenticated;
grant execute on function public.bulletin_review_listing(uuid,boolean) to service_role;

-- Support FK checks, moderation reports and participant conversation retrieval.
create index bulletin_reports_listing_idx on public.bulletin_reports(listing_id);
create index bulletin_saved_listing_idx on public.bulletin_saved(listing_id);
create index bulletin_threads_buyer_idx on public.bulletin_threads(buyer_id,created_at desc);
create index bulletin_threads_seller_idx on public.bulletin_threads(seller_id,created_at desc);
create index bulletin_ai_usage_day_idx on public.bulletin_ai_usage(usage_day);

-- Do not expose the review queue or quota records to ordinary users.
-- These intentional policies make their deny-by-default status explicit.
create policy bulletin_reports_admin_only on public.bulletin_reports for all to service_role using(true) with check(true);
create policy bulletin_ai_usage_admin_only on public.bulletin_ai_usage for all to service_role using(true) with check(true);
commit;
