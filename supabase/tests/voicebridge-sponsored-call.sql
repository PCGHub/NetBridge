-- Disposable end-to-end fixture. A verified VoiceBridge subject is represented
-- by a fixture UUID. VoiceBridge's hosted call lifecycle is outside this test.
begin;
truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations,
  netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;
delete from netbridge.call_presence;
delete from netbridge.simulated_data_observations;
delete from netbridge.simulated_data_quotes;
update netbridge.simulation_wallet set enabled=true, api_enabled=true, communication_paused=false,
  budget_kobo=10000, daily_cap_kobo=10000, monthly_cap_kobo=10000, cooldown_seconds=0;
update netbridge.eligibility set enabled=true, daily_limit_kobo=10000, monthly_limit_kobo=10000;
update netbridge.simulation_recipients set revoked_at=null, consent_until=clock_timestamp()+interval '5 minutes';

do $$
declare
  caller constant uuid := '00000000-0000-0000-0000-000000000001';
  recipient constant uuid := '00000000-0000-0000-0000-000000000002';
  caller_subject constant uuid := '79000000-0000-4000-8001-000000000001';
  subject constant uuid := '79000000-0000-4000-8001-000000000002';
  issuer constant text := 'https://voicebridge.example/auth/v1';
  fixture_request uuid := gen_random_uuid();
  cancelled_request uuid := gen_random_uuid();
  early_close uuid := gen_random_uuid();
  uncertain_request uuid := gen_random_uuid();
  uncertain_order uuid;
  cancelled_order uuid;
  activation uuid;
  allocation uuid;
  outcome text;
  expiry bigint := floor(extract(epoch from clock_timestamp())) + 20;
  signing_key bytea := decode(repeat('ab', 32), 'hex');
  signature text;
begin
  insert into netbridge.voicebridge_simulation_identities (issuer, subject, netbridge_user_id)
    values (issuer, subject, recipient), (issuer, caller_subject, caller);
  if has_table_privilege('netbridge_simulation_worker','netbridge.simulation_orders','UPDATE')
    or has_function_privilege('netbridge_simulation_worker','netbridge.allocate_simulated_call_data(uuid)','EXECUTE')
    then raise exception 'Worker can bypass the queue'; end if;

  insert into netbridge.simulated_data_observations values (recipient,'MTN','data_unavailable',0,clock_timestamp());
  insert into netbridge.simulated_data_quotes(product_id,carrier,coverage,amount_kobo,expires_at)
    values ('sim-mtn-100','MTN','unrestricted',10000,clock_timestamp()+interval '5 minutes');

  if has_function_privilege('authenticated','public.netbridge_apply_voicebridge_simulated_call(text,uuid,uuid,uuid,text)','EXECUTE')
    or has_function_privilege('service_role','public.netbridge_apply_voicebridge_simulated_call(text,uuid,uuid,uuid,text)','EXECUTE')
    or has_function_privilege('netbridge_simulation_worker','public.netbridge_apply_voicebridge_simulated_call(text,uuid,uuid,uuid,text)','EXECUTE')
    then raise exception 'Unscoped access to bridge'; end if;
  set local role netbridge_voicebridge_simulation_bridge;
  if public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,early_close,'cancel') <> 'OK'
    or public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,early_close,'invite') <> 'CLOSED'
    or public.netbridge_apply_voicebridge_simulated_call(issuer,subject,caller_subject,early_close,'invite') <> 'DENIED'
    then raise exception 'Terminal marker did not fence late invitation'; end if;
  if public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,cancelled_request,'invite') <> 'OK'
    or public.netbridge_apply_voicebridge_simulated_call(issuer,subject,caller_subject,cancelled_request,'cancel') <> 'DENIED'
    or public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,cancelled_request,'cancel') <> 'OK'
    or public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,cancelled_request,'cancel') <> 'OK'
    then raise exception 'Cancellation was unauthorized or not idempotent'; end if;
  reset role;
  select order_id into strict cancelled_order from netbridge.call_activations
    where request_key = cancelled_request and cancelled_at is not null;
  if (select state from netbridge.simulation_orders where id=cancelled_order) is distinct from 'failed'
    or (select count(*) from netbridge.simulation_ledger where order_id=cancelled_order and event='release') <> 1
    or exists (select from netbridge.simulation_ledger where order_id=cancelled_order and event='capture')
    then raise exception 'Cancelled reservation did not release exactly once'; end if;

  update netbridge.simulated_data_quotes set delivery_scenario='uncertain';
  set local role netbridge_voicebridge_simulation_bridge;
  if public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,uncertain_request,'invite') <> 'OK'
    then raise exception 'Uncertain fixture invitation failed'; end if;
  reset role;
  select order_id into strict uncertain_order from netbridge.call_activations where request_key = uncertain_request;
  if (netbridge.process_simulation()).state <> 'unknown' then raise exception 'Expected unknown delivery'; end if;
  update netbridge.voicebridge_simulation_identities set revoked_at=clock_timestamp() where netbridge_user_id=recipient;
  set local role netbridge_voicebridge_simulation_bridge;
  if public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,uncertain_request,'cancel') <> 'OK'
    then raise exception 'Revoked identity prevented cleanup'; end if;
  reset role;
  if (select state from netbridge.simulation_orders where id=uncertain_order) is distinct from 'failed'
    or (select count(*) from netbridge.simulation_ledger where order_id=uncertain_order and event='release') <> 1
    or exists (select from netbridge.simulation_ledger where order_id=uncertain_order and event='capture')
    then raise exception 'Unknown simulation survived close'; end if;
  update netbridge.voicebridge_simulation_identities set revoked_at=null where netbridge_user_id=recipient;
  update netbridge.simulated_data_quotes set delivery_scenario='success';

  set local role netbridge_voicebridge_simulation_bridge;
  if public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,fixture_request,'invite') <> 'OK'
    or public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,fixture_request,'invite') <> 'OK'
    or public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,caller,fixture_request,'invite') <> 'DENIED'
    or public.netbridge_apply_voicebridge_simulated_call(issuer,caller_subject,subject,fixture_request,'accept') <> 'DENIED'
    or nullif(current_setting('request.jwt.claim.sub', true), '') is not null
    then raise exception 'Invitation, safe retry or role isolation failed'; end if;
  reset role;
  select id, order_id into strict activation, allocation from netbridge.call_activations a
    where a.request_key = fixture_request;
  if allocation is null then raise exception 'Eligible invitation did not reserve'; end if;
  set local role netbridge_simulation_worker;
  outcome := (netbridge.process_simulation()).state;
  reset role;
  if outcome is distinct from 'delivered' then
    raise exception 'Simulator did not deliver'; end if;

  insert into netbridge.voicebridge_simulation_read_keys values (issuer, signing_key);
  signature := encode(extensions.hmac(convert_to(concat_ws(chr(10), 'netbridge-simulation-read-v1',
    issuer, subject::text, allocation::text, expiry::text), 'UTF8'), signing_key, 'sha256'), 'hex');
  set local role anon;
  if (select state from public.netbridge_verify_voicebridge_simulation_read(issuer,subject,allocation,expiry,signature))
    is distinct from 'delivered' then raise exception 'Linked identity cannot read delivery'; end if;
  if exists (select from public.netbridge_verify_voicebridge_simulation_read(issuer,caller,allocation,expiry,signature))
    then raise exception 'Another identity could replay signed delivery'; end if;
  reset role;

  perform set_config('request.jwt.claim.sub',recipient::text,true);
  if public.netbridge_call_action('accept',activation) <> 'DENIED' then
    raise exception 'Simulated delivery incorrectly implied reachability'; end if;
  if public.netbridge_call_action('presence') <> 'OK'
    or public.netbridge_call_action('accept',activation) <> 'OK' then
    raise exception 'Reachable recipient could not accept'; end if;

  if (select count(*) from netbridge.simulation_orders) <> 3
    or (select count(*) from netbridge.simulation_ledger where order_id=allocation and event='reserve') <> 1
    or (select count(*) from netbridge.simulation_ledger where order_id=allocation and event='capture') <> 1
    or exists (select from netbridge.vtpass_sandbox_attempts)
    then raise exception 'Unexpected order, ledger entries or VTpass activity'; end if;
end $$;
rollback;
