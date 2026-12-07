-- Behavioral checks run in a rollback-only transaction on the fixture database.
begin;
update netbridge.simulation_wallet set communication_paused=false where singleton;
create role call_cleanup_other login;
grant netbridge_call_cleanup to call_cleanup_other with inherit true, set false;
insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-4000-a000-000000000001','caller@example.test', now()),
  ('00000000-0000-4000-a000-000000000002','recipient@example.test', now()),
  ('00000000-0000-4000-a000-000000000003','unverified@example.test', null),
  ('00000000-0000-4000-a000-000000000004','outsider@example.test', now())
on conflict (id) do update set email_confirmed_at=excluded.email_confirmed_at;
insert into netbridge.call_activations(id,caller_id,recipient_id,request_key,accepted_at,expires_at,cancelled_at)
values
 ('10000000-0000-4000-a000-000000000001','00000000-0000-4000-a000-000000000001','00000000-0000-4000-a000-000000000002',
  gen_random_uuid(),now(),now()+interval '5 minutes',null),
 ('10000000-0000-4000-a000-000000000002','00000000-0000-4000-a000-000000000001','00000000-0000-4000-a000-000000000002',
  gen_random_uuid(),now(),now()+interval '5 minutes',now()),
 ('10000000-0000-4000-a000-000000000003','00000000-0000-4000-a000-000000000001','00000000-0000-4000-a000-000000000003',
  gen_random_uuid(),now(),now()+interval '5 minutes',null);

set session authorization call_cleanup_fixture;
do $$
declare
  probe text;
  worker uuid := '20000000-0000-4000-a000-000000000001';
  ended uuid := '10000000-0000-4000-a000-000000000002';
  active uuid := '10000000-0000-4000-a000-000000000001';
begin
  foreach probe in array array[
    'select id from auth.users', 'select caller_id from netbridge.call_activations',
    'select enabled from netbridge.simulation_wallet', 'select amount_kobo from netbridge.simulation_ledger',
    'select * from netbridge.simulation_orders', 'select * from netbridge.vtpass_sandbox_attempts',
    'select * from netbridge.verified_numbers', 'select * from netbridge.audit_logs',
    'select holder from netbridge.call_cleanup_lease', 'select netbridge.process_communication_queue()',
    'select public.netbridge_communication_operations(true)', 'select public.netbridge_call_state()',
    'set role authenticated', 'set role netbridge_call_lease_owner'
  ] loop
    begin
      execute probe;
      raise exception 'Cleanup login unexpectedly allowed: %', probe;
    exception when insufficient_privilege then null;
    end;
  end loop;
  if exists (select from netbridge.terminal_call_rooms(worker,array[ended]))
    then raise exception 'Terminal lookup worked without a lease'; end if;
  if not netbridge.claim_call_cleanup_lease(worker) then raise exception 'Expected lease acquisition'; end if;
  if (select array_agg(a) from netbridge.terminal_call_rooms(worker,array[active,ended]) a)
    is distinct from array[ended] then raise exception 'Terminal lookup scope incorrect'; end if;
  if exists (select from netbridge.terminal_call_rooms(worker,array_fill(ended,array[21])))
    then raise exception 'Oversized lookup accepted'; end if;
end
$$;

set session authorization call_cleanup_other;
do $$
declare
  worker uuid := '20000000-0000-4000-a000-000000000001';
begin
  if netbridge.claim_call_cleanup_lease(worker) or netbridge.claim_call_cleanup_lease(worker,true)
    or exists (select from netbridge.terminal_call_rooms(worker,array['10000000-0000-4000-a000-000000000002'::uuid]))
    then raise exception 'A different login borrowed the lease UUID'; end if;
end
$$;
reset session authorization;
update netbridge.call_cleanup_lease set valid_until=clock_timestamp()-interval '1 second';
set session authorization call_cleanup_fixture;
do $$
begin
  if exists (select from netbridge.terminal_call_rooms('20000000-0000-4000-a000-000000000001',
       array['10000000-0000-4000-a000-000000000002'::uuid]))
    then raise exception 'Expired lease authorized a lookup'; end if;
end
$$;
set session authorization call_cleanup_other;
do $$
begin
  if not netbridge.claim_call_cleanup_lease('20000000-0000-4000-a000-000000000002')
    then raise exception 'Expired lease could not be taken over'; end if;
end
$$;
reset session authorization;

set local role authenticated;
do $$
declare
  active uuid := '10000000-0000-4000-a000-000000000001';
begin
  perform set_config('request.jwt.claim.sub','',true);
  if public.netbridge_claim_media_room(active) <> 'DENIED' then raise exception 'No identity'; end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000000004',true);
  if public.netbridge_claim_media_room(active) <> 'DENIED' then raise exception 'Outsider'; end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000000003',true);
  if public.netbridge_claim_media_room('10000000-0000-4000-a000-000000000003') <> 'DENIED'
    then raise exception 'Unverified participant'; end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000000001',true);
  if public.netbridge_claim_media_room(active) <> 'CREATE' then raise exception 'Verified caller claim'; end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000000002',true);
  if public.netbridge_claim_media_room(active) <> 'EXISTING' then raise exception 'Second participant claim'; end if;
  if public.netbridge_claim_media_room('10000000-0000-4000-a000-000000000002') <> 'DENIED'
    then raise exception 'Cancelled call claim'; end if;
end
$$;
reset role;
update netbridge.simulation_wallet set communication_paused=true where singleton;
update netbridge.simulation_wallet set communication_paused=false where singleton;
set local role authenticated;
do $$
begin
  if public.netbridge_claim_media_room('10000000-0000-4000-a000-000000000001') <> 'DENIED'
    then raise exception 'Shutdown call revived'; end if;
end
$$;
reset role;
select 'PASSED' as managed_call_security_behavior;
rollback;
