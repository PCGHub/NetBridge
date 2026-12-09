truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations, netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;
update netbridge.simulation_wallet set enabled = true, api_enabled = true, budget_kobo = 100000,
  daily_cap_kobo = 100000, monthly_cap_kobo = 100000, cooldown_seconds = 0;
update auth.users set email_confirmed_at = now(),
  raw_app_meta_data = case when id::text like '%000003' then '{"role":"admin"}'::jsonb else '{}'::jsonb end;
update netbridge.simulation_recipients set revoked_at = null, consent_until = now() + interval '1 day';
update netbridge.eligibility set daily_limit_kobo = 50000, monthly_limit_kobo = 50000;

insert into netbridge.simulated_data_quotes(product_id,carrier,coverage,amount_kobo,expires_at)
values ('sim-mtn-100','MTN','unrestricted',10000,clock_timestamp() + interval '5 minutes');
insert into netbridge.simulated_data_observations values
('00000000-0000-0000-0000-000000000002','MTN','data_unavailable',0,clock_timestamp());

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
declare
  recipient uuid := '00000000-0000-0000-0000-000000000002';
  stranger uuid := '00000000-0000-0000-0000-000000000003';
  request uuid := '00000000-0000-0000-0000-000000000011';
  invitation uuid;
begin
  if public.netbridge_call_action('invite', recipient, request) <> 'OK'
    or public.netbridge_call_action('invite', recipient, request) <> 'OK' then raise exception 'invite idempotency'; end if;
  if public.netbridge_call_action('invite', stranger, request) <> 'IDEMPOTENCY_CONFLICT' then raise exception 'idempotency conflict'; end if;
  if jsonb_array_length(public.netbridge_call_state()->'calls') <> 1 then raise exception 'duplicated invite'; end if;
  select (call->>'id')::uuid into invitation from jsonb_array_elements(public.netbridge_call_state()->'calls') call;
  if public.netbridge_call_state()->'calls'->0->>'allocation_state' is distinct from 'reserved'
    then raise exception 'incoming sponsorship missing'; end if;
  if public.netbridge_call_action('accept', invitation) <> 'DENIED' then raise exception 'caller accepted'; end if;
  perform set_config('request.jwt.claim.sub', stranger::text, false);
  if jsonb_array_length(public.netbridge_call_state()->'calls') <> 0
    or public.netbridge_call_action('cancel', invitation) <> 'DENIED' then raise exception 'cross-account access'; end if;
  perform set_config('request.jwt.claim.sub', recipient::text, false);
  if public.netbridge_call_action('accept', invitation) <> 'DENIED' then raise exception 'unreachable accepted'; end if;
  perform public.netbridge_call_action('presence');
  if public.netbridge_call_action('accept', invitation) <> 'OK' then raise exception 'recipient acceptance'; end if;
  if public.netbridge_call_state()->'calls'->0->>'state' is distinct from 'accepted'
    or public.netbridge_call_state()->'calls'->0->>'allocation_state' is distinct from 'failed'
    then raise exception 'unused reservation not released'; end if;
  if public.netbridge_call_action('cancel', invitation) <> 'OK' then raise exception 'cancel accepted call'; end if;
  if public.netbridge_call_state()->'calls'->0->>'state' is distinct from 'cancelled' then raise exception 'persistent cancellation'; end if;
end
$$;

reset role;
delete from netbridge.call_presence;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.netbridge_call_action('invite','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000012');
create temporary table telemetry_ledger_before as
  select null::bigint as entries where false;
reset role;
insert into telemetry_ledger_before select count(*) from netbridge.simulation_ledger;
set role authenticated;
select public.netbridge_record_audio_lab('00000000-0000-0000-0000-000000000021', 1234, 500);
select public.netbridge_record_audio_lab('00000000-0000-0000-0000-000000000021', 1800000, 1000000000);
reset role;
do $$
begin
  if (select count(*) from netbridge.simulation_ledger) <> (select entries from telemetry_ledger_before)
    or (select transport_bytes from netbridge.audio_lab_usage where session_id = '00000000-0000-0000-0000-000000000021') <> 500
    then raise exception 'client telemetry mutated ledger or replaced prior observation'; end if;
end
$$;
drop table telemetry_ledger_before;
update netbridge.call_activations set expires_at = clock_timestamp() - interval '1 second' where cancelled_at is null;
set role netbridge_simulation_worker;
select netbridge.expire_call_activations();
reset role;

do $$
begin
  if (select count(*) from netbridge.call_activations a join netbridge.simulation_orders o on o.id = a.order_id
      where a.expired_at is not null and o.state = 'failed') <> 1 then raise exception 'expiry did not release reservation'; end if;
end
$$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
set request.jwt.claims = '{"aal":"aal1"}';
do $$
begin
  if public.netbridge_communication_operations(true) is not null then raise exception 'AAL1 shutdown'; end if;
end
$$;
set request.jwt.claims = '{"aal":"aal2"}';
do $$
declare result jsonb;
begin
  result := public.netbridge_communication_operations(true);
  if result is null or not (result->>'communicationsPaused')::boolean or (result->>'walletEnabled')::boolean or (result->>'reservationEnabled')::boolean
    or (result->>'labSessions')::int <> 1 or (result->>'labTransportBytes')::int <> 500 then
    raise exception 'admin operations totals or shutdown';
  end if;
  if public.netbridge_call_action('invite','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000022') <> 'PAUSED'
    then raise exception 'invitation bypassed emergency shutdown'; end if;
end
$$;
reset role;
select 'PASSED' as communication_checks;
