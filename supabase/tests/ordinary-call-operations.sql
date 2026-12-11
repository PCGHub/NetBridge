begin;
insert into auth.users(id,email,raw_app_meta_data,email_confirmed_at) values
  ('51000000-0000-4000-a000-000000000001','ops-admin@example.test','{"role":"admin"}',now()),
  ('51000000-0000-4000-a000-000000000002','ops-caller@example.test','{}',now()),
  ('51000000-0000-4000-a000-000000000003','ops-recipient@example.test','{}',now());
update netbridge.simulation_wallet set communication_paused=true, enabled=false, api_enabled=false, vtpass_enabled=false where singleton;
update netbridge.call_cleanup_lease set last_healthy_at=null where singleton;
create temp table operations_baseline as select count(*) as orders from netbridge.simulation_orders;

do $$
begin
  if has_function_privilege('anon','public.netbridge_manage_ordinary_calls(text,text)','EXECUTE')
    or has_function_privilege('authenticated','netbridge.report_call_cleanup_health(uuid,boolean)','EXECUTE')
    or has_table_privilege('authenticated','netbridge.call_cleanup_lease','UPDATE')
    then raise exception 'ordinary operations privilege leak'; end if;
end
$$;

set role authenticated;
set request.jwt.claim.sub = '51000000-0000-4000-a000-000000000002';
set request.jwt.claims = '{"aal":"aal2"}';
do $$ begin
  if public.netbridge_manage_ordinary_calls('suspend') is not null then raise exception 'nonadmin mutation'; end if;
end $$;
set request.jwt.claim.sub = '51000000-0000-4000-a000-000000000001';
set request.jwt.claims = '{"aal":"aal1"}';
do $$ begin
  if public.netbridge_manage_ordinary_calls('suspend') is not null then raise exception 'AAL1 mutation'; end if;
end $$;
set request.jwt.claims = '{"aal":"aal2"}';
do $$
declare revision text := public.netbridge_manage_ordinary_calls('status')->>'revision';
begin
  if public.netbridge_manage_ordinary_calls('resume', revision)->>'outcome' is distinct from 'CLEANUP_UNAVAILABLE'
    then raise exception 'resumed without cleanup'; end if;
end $$;
reset role;

set session authorization call_cleanup_fixture;
do $$ begin
  if netbridge.report_call_cleanup_health('51000000-0000-4000-a000-000000000005', true)
    then raise exception 'heartbeat without lease'; end if;
  if not netbridge.claim_call_cleanup_lease('51000000-0000-4000-a000-000000000005')
    or not netbridge.report_call_cleanup_health('51000000-0000-4000-a000-000000000005', true)
    then raise exception 'worker heartbeat unavailable'; end if;
end $$;
reset session authorization;

set role authenticated;
do $$
declare revision text := public.netbridge_manage_ordinary_calls('status')->>'revision';
begin
  perform public.netbridge_communication_operations(true);
  if public.netbridge_manage_ordinary_calls('resume', revision)->>'outcome' is distinct from 'STALE'
    then raise exception 'stale resume overturned emergency shutdown'; end if;
  revision := public.netbridge_manage_ordinary_calls('status')->>'revision';
  if public.netbridge_manage_ordinary_calls('resume', revision)->>'paused' is distinct from 'false'
    then raise exception 'ordinary call resume failed'; end if;
end $$;
set request.jwt.claim.sub = '51000000-0000-4000-a000-000000000002';
do $$ begin
  if public.netbridge_call_action('invite','51000000-0000-4000-a000-000000000003','51000000-0000-4000-a000-000000000004') <> 'OK'
    then raise exception 'ordinary invitation failed'; end if;
end $$;
reset role;
select id as invitation from netbridge.call_activations where request_key='51000000-0000-4000-a000-000000000004' \gset
select set_config('netbridge.fixture.invitation', :'invitation', true);
set role authenticated;
set request.jwt.claim.sub = '51000000-0000-4000-a000-000000000003';
do $$
declare call_id uuid := current_setting('netbridge.fixture.invitation')::uuid;
begin
  if public.netbridge_call_action('cancel',call_id) <> 'OK'
    or public.netbridge_call_action('accept',call_id) <> 'DENIED'
    then raise exception 'recipient rejection did not close the invitation'; end if;
end $$;

set request.jwt.claim.sub = '51000000-0000-4000-a000-000000000001';
do $$ begin
  if public.netbridge_manage_ordinary_calls('suspend')->>'paused' is distinct from 'true'
    then raise exception 'ordinary call suspension failed'; end if;
end $$;
reset role;
do $$ begin
  if exists(select from netbridge.simulation_wallet where enabled or api_enabled or vtpass_enabled)
    or (select count(*) from netbridge.simulation_orders) <> (select orders from operations_baseline)
    then raise exception 'ordinary calling changed financial state'; end if;
  if (select count(*) from netbridge.audit_logs where actor_id='51000000-0000-4000-a000-000000000001'
    and happened_at is not null and communication_details ?& array['previousPaused','newPaused','outcome']) <> 4
    then raise exception 'communication audit incomplete'; end if;
end $$;
rollback;
select 'PASSED' as ordinary_call_operations;
