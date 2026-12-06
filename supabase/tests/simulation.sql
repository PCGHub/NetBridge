create function pg_temp.ensure(ok boolean, message text)
returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception '%', message; end if;
end $$;

select pg_temp.ensure(
  (select count(*) = 28 and bool_and(rowsecurity) from pg_tables where schemaname = 'netbridge'),
  'RLS coverage'
);
select pg_temp.ensure(not has_function_privilege('authenticated',
  'netbridge.reserve_simulation(uuid,text,text,text)', 'EXECUTE'), 'client can reserve');
select pg_temp.ensure(not has_function_privilege('anon',
  'netbridge.process_simulation()', 'EXECUTE'), 'anonymous client can process');

insert into auth.users select ('00000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid from generate_series(1, 3) i;
insert into netbridge.verified_numbers (user_id, msisdn, verified_at)
select id, '+234803123456' || row_number() over (order by id), clock_timestamp() from auth.users;
insert into netbridge.simulation_recipients (user_id, verified_number_id, consent_until)
select user_id, id, clock_timestamp() + interval '1 hour' from netbridge.verified_numbers;
insert into netbridge.eligibility (user_id, enabled, daily_limit_kobo, monthly_limit_kobo)
select id, true, 10000, 20000 from auth.users;

do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000001';
  other_actor uuid := '00000000-0000-0000-0000-000000000002';
  first_order uuid;
begin
  begin
    perform netbridge.reserve_simulation(actor, 'first-request-0001', 'sim-mtn-100', 'uncertain');
    raise exception 'expected disabled wallet';
  exception when raise_exception then
    if sqlerrm <> 'SIMULATION_DENIED' then raise; end if;
  end;

  update netbridge.simulation_wallet set enabled = true, budget_kobo = 30000,
    daily_cap_kobo = 10000, monthly_cap_kobo = 20000, cooldown_seconds = 0;

  first_order := (netbridge.reserve_simulation(actor, 'first-request-0001', 'sim-mtn-100', 'uncertain')).id;
  perform pg_temp.ensure((netbridge.reserve_simulation(actor, 'first-request-0001', 'sim-mtn-100', 'uncertain')).id = first_order,
    'idempotent reservation');
  begin
    perform netbridge.reserve_simulation(actor, 'first-request-0001', 'sim-glo-100', 'uncertain');
    raise exception 'expected idempotency conflict';
  exception when raise_exception then
    if sqlerrm <> 'IDEMPOTENCY_CONFLICT' then raise; end if;
  end;
  perform pg_temp.ensure((netbridge.process_simulation()).state = 'unknown', 'unknown state');
  perform pg_temp.ensure((netbridge.process_simulation()).id is null, 'unknown must never requeue');

  update netbridge.simulation_orders set created_at = clock_timestamp() - interval '40 days' where id = first_order;
  begin
    perform netbridge.reserve_simulation(other_actor, 'second-request-0001', 'sim-mtn-100', 'delay');
    raise exception 'expected old reserve to count against daily cap';
  exception when raise_exception then
    if sqlerrm <> 'SIMULATION_LIMIT' then raise; end if;
  end;
  perform pg_temp.ensure((netbridge.settle_simulation(first_order, 'failed')).state = 'failed', 'release');
  perform pg_temp.ensure((netbridge.settle_simulation(first_order, 'failed')).state = 'failed', 'repeated settlement');
  perform pg_temp.ensure((select count(*) = 2 from netbridge.simulation_ledger where order_id = first_order), 'double ledger event');

  update netbridge.simulation_recipients set verified_number_id =
    (select id from netbridge.verified_numbers where user_id = actor) where user_id = other_actor;
  begin
    perform netbridge.reserve_simulation(other_actor, 'second-request-0001', 'sim-mtn-100', 'delay');
    raise exception 'expected owner mismatch denial';
  exception when raise_exception then
    if sqlerrm <> 'SIMULATION_DENIED' then raise; end if;
  end;
  update netbridge.simulation_recipients set verified_number_id =
    (select id from netbridge.verified_numbers where user_id = other_actor) where user_id = other_actor;

  perform netbridge.reserve_simulation(other_actor, 'second-request-0001', 'sim-mtn-100', 'delay');
  update netbridge.simulation_wallet set enabled = false;
  perform pg_temp.ensure((netbridge.process_simulation()).id is null, 'shutdown stops queued processing');
  update netbridge.simulation_wallet set enabled = true;
  perform pg_temp.ensure((netbridge.process_simulation()).state = 'pending', 'delayed simulation');
  perform pg_temp.ensure((netbridge.process_simulation()).id is null, 'delay remains queued');
  update netbridge.simulation_orders set ready_at = clock_timestamp() where state = 'pending';
  perform pg_temp.ensure((netbridge.process_simulation()).state = 'delivered', 'pending order completes once due');
end $$;

select pg_temp.ensure(not has_function_privilege('anon',
  'public.netbridge_simulation_account_summary()', 'EXECUTE'), 'anon may access protected summary');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.ensure(
  (select jsonb_array_length(summary->'allocations') = 1
    and summary->'allocations'->0->>'state' = 'failed'
    and summary->>'eligible' = 'true'
    and summary->'allocations'->0->>'request_key' is null
    from public.netbridge_simulation_account_summary() summary),
  'own history only with sanitized fields'
);
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.ensure(
  (select summary->'allocations' = '[]'::jsonb from public.netbridge_simulation_account_summary() summary),
  'third account cannot read another account history'
);
reset role;

select pg_temp.ensure(not has_table_privilege('netbridge_simulation_worker',
  'netbridge.simulation_orders', 'SELECT,INSERT,UPDATE,DELETE'), 'worker has raw table access');
select pg_temp.ensure(not has_function_privilege('netbridge_simulation_worker',
  'netbridge.settle_simulation(uuid,text)', 'EXECUTE'), 'worker can resolve unknown orders');
update netbridge.simulation_wallet set daily_cap_kobo = 20000;
select netbridge.reserve_simulation('00000000-0000-0000-0000-000000000001','worker-fail-key-01','sim-mtn-100','failure');
set role netbridge_simulation_worker;
select pg_temp.ensure((netbridge.process_simulation()).state = 'failed', 'worker cannot process queued failed scenario');
reset role;

truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations, netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;
update netbridge.simulation_wallet set budget_kobo = 10000;
