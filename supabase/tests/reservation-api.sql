create function pg_temp.ensure(ok boolean, message text)
returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception '%', message; end if;
end $$;
truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations, netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;
update netbridge.simulation_wallet set budget_kobo = 30000;
select pg_temp.ensure(not has_function_privilege('anon', 'public.netbridge_request_simulation(text,text)', 'EXECUTE'), 'anonymous execute');
select pg_temp.ensure(not has_table_privilege('authenticated', 'netbridge.simulation_request_rate', 'UPDATE'), 'client may reset rate counter');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.ensure(public.netbridge_request_simulation('api-request-key-001','sim-mtn-100')->>'code' = 'SPONSORSHIP_DISABLED', 'API enabled by default');
reset role;
update netbridge.simulation_wallet set api_enabled = true;
update netbridge.simulation_recipients set revoked_at = now()
  where user_id = '00000000-0000-0000-0000-000000000002';
update auth.users set email_confirmed_at = null where id = '00000000-0000-0000-0000-000000000003';

set role authenticated;
select pg_temp.ensure(public.netbridge_request_simulation('api-request-key-001','sim-mtn-100')->>'code' = 'ACCEPTED', 'first reservation');
select pg_temp.ensure(public.netbridge_request_simulation('api-request-key-001','sim-mtn-100')->>'code' = 'ACCEPTED', 'idempotent repeat');
select pg_temp.ensure(public.netbridge_request_simulation('api-request-key-001','sim-glo-100')->>'code' = 'IDEMPOTENCY_CONFLICT', 'conflicting retry');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.ensure(public.netbridge_request_simulation('api-request-key-001','sim-mtn-100')->>'code' = 'SIMULATION_DENIED', 'different actor accessed existing reservation or bypassed revoked consent');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.ensure(public.netbridge_request_simulation('api-request-key-003','sim-mtn-100')->>'code' = 'UNAUTHORIZED', 'unconfirmed email allowed');
reset role;

-- Fill the actor's current bucket, then verify the bounded audit record.
update netbridge.simulation_request_rate set window_start = date_trunc('minute', now(), 'UTC'), attempts = 7
where user_id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.ensure(public.netbridge_request_simulation(null,null)->>'code' = 'INVALID_REQUEST', 'invalid request not counted');
select pg_temp.ensure(public.netbridge_request_simulation('api-request-key-001','sim-mtn-100')->>'code' = 'RATE_LIMIT', 'rate limit bypass via idempotency');
select pg_temp.ensure(public.netbridge_request_simulation(null,null)->>'code' = 'RATE_LIMIT', 'rate limit bypass by invalid request');
reset role;
select pg_temp.ensure((select count(*) = 1 from netbridge.simulation_orders), 'duplicate reservation');
select pg_temp.ensure((select count(*) = 1 from netbridge.audit_logs where action = 'simulation_request:RATE_LIMIT'), 'missing or duplicated rate-limit audit');
select pg_temp.ensure((select count(*) = 2 from netbridge.audit_logs where action = 'simulation_request:ACCEPTED' and target_id is not null), 'missing accepted audit');
