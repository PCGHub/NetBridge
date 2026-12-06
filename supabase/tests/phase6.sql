-- Disposable fixtures only. Exercise the same policy and ledger used by invitations.
truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations,
  netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;
delete from netbridge.call_presence;
delete from netbridge.simulated_data_observations;
delete from netbridge.simulated_data_quotes;
update netbridge.simulation_wallet set enabled = false, api_enabled = false, communication_paused = false,
  budget_kobo = 100000, daily_cap_kobo = 100000, monthly_cap_kobo = 100000, cooldown_seconds = 0;
update netbridge.eligibility set enabled = true, daily_limit_kobo = 100000, monthly_limit_kobo = 100000;
update netbridge.simulation_recipients set revoked_at = null, consent_until = clock_timestamp() + interval '5 minutes';

do $$
declare
  caller uuid := '00000000-0000-0000-0000-000000000001';
  recipient uuid := '00000000-0000-0000-0000-000000000002';
  invitation uuid;
  quote_id uuid;
  allocation uuid;
  evaluated_at timestamptz := clock_timestamp();
begin
  if has_function_privilege('authenticated','netbridge.allocate_simulated_call_data(uuid)','EXECUTE')
    or has_function_privilege('service_role','netbridge.allocate_simulated_call_data(uuid)','EXECUTE')
    or has_table_privilege('authenticated','netbridge.simulated_data_observations','INSERT,UPDATE')
    then raise exception 'untrusted authority over synthetic fixtures'; end if;

  insert into netbridge.call_activations(caller_id,recipient_id,request_key)
    values(caller,recipient,gen_random_uuid()) returning id into invitation;
  if netbridge.allocate_simulated_call_data(invitation) <> 'DISABLED' then raise exception 'default-off gate'; end if;
  update netbridge.simulation_wallet set enabled = true, api_enabled = true;

  -- No observation, a disconnected client, unknown balance and stale events
  -- cannot establish lack of data. Use a fixed clock for freshness boundaries.
  if netbridge.allocate_simulated_call_data(invitation) <> 'NO_VERIFIED_NEED' then raise exception 'missing observation accepted'; end if;
  insert into netbridge.simulated_data_observations values (recipient,'MTN','offline',0,evaluated_at);
  if netbridge.simulated_call_needs_data(recipient,evaluated_at) then raise exception 'offline inferred need'; end if;
  update netbridge.simulated_data_observations set connectivity='unknown';
  if netbridge.simulated_call_needs_data(recipient,evaluated_at) then raise exception 'unknown connectivity inferred need'; end if;
  update netbridge.simulated_data_observations set connectivity='data_unavailable', balance_mb=null;
  if netbridge.simulated_call_needs_data(recipient,evaluated_at) then raise exception 'unknown balance inferred need'; end if;
  update netbridge.simulated_data_observations set balance_mb=0, observed_at=evaluated_at - interval '60 seconds';
  if netbridge.simulated_call_needs_data(recipient,evaluated_at) then raise exception 'stale evidence accepted'; end if;
  update netbridge.simulated_data_observations set observed_at=evaluated_at + interval '1 second';
  if netbridge.simulated_call_needs_data(recipient,evaluated_at) then raise exception 'future evidence accepted'; end if;
  update netbridge.simulated_data_observations set observed_at=clock_timestamp();
  insert into netbridge.call_presence values(recipient,clock_timestamp());
  if netbridge.allocate_simulated_call_data(invitation) <> 'NO_VERIFIED_NEED' then raise exception 'reachable recipient allocated'; end if;
  delete from netbridge.call_presence;

  insert into netbridge.simulated_data_quotes(product_id,carrier,coverage,amount_kobo,expires_at) values
    ('sim-mtn-100','MTN','restricted',10000,clock_timestamp()+interval '5 minutes'),
    ('sim-glo-100','GLO','unrestricted',10000,clock_timestamp()+interval '5 minutes'),
    ('sim-mtn-100','MTN','unrestricted',10000,clock_timestamp()-interval '1 second'),
    ('sim-mtn-100','MTN','unrestricted',9999,clock_timestamp()+interval '5 minutes');
  if netbridge.allocate_simulated_call_data(invitation) <> 'NO_APPROVED_QUOTE' then
    raise exception 'restricted, wrong carrier, stale quote or wrong price accepted'; end if;
  insert into netbridge.simulated_data_quotes(product_id,carrier,coverage,amount_kobo,expires_at)
    values ('sim-mtn-100','MTN','unrestricted',10000,clock_timestamp()+interval '5 minutes') returning id into quote_id;

  update netbridge.simulation_wallet set budget_kobo=9999;
  if netbridge.allocate_simulated_call_data(invitation) <> 'SIMULATION_LIMIT' then raise exception 'budget bypass'; end if;
  update netbridge.simulation_wallet set budget_kobo=100000;
  update netbridge.eligibility set daily_limit_kobo=9999 where user_id=recipient;
  if netbridge.allocate_simulated_call_data(invitation) <> 'SIMULATION_LIMIT' then raise exception 'user cap bypass'; end if;
  update netbridge.eligibility set daily_limit_kobo=100000 where user_id=recipient;
  update netbridge.simulation_recipients set revoked_at=clock_timestamp() where user_id=recipient;
  if netbridge.allocate_simulated_call_data(invitation) <> 'SIMULATION_DENIED' then raise exception 'revoked consent accepted'; end if;
  update netbridge.simulation_recipients set revoked_at=null where user_id=recipient;

  if netbridge.allocate_simulated_call_data(invitation) <> 'RESERVED'
    or netbridge.allocate_simulated_call_data(invitation) <> 'EXISTING' then raise exception 'reservation not idempotent'; end if;
  select order_id into allocation from netbridge.call_activations where id=invitation and simulation_quote_id=quote_id;
  update netbridge.simulated_data_quotes set expires_at=clock_timestamp()-interval '1 second' where id=quote_id;
  perform netbridge.process_communication_queue();
  if (select state from netbridge.simulation_orders where id=allocation) is distinct from 'failed'
    then raise exception 'stale reservation quote settled'; end if;
  if (select count(*) from netbridge.simulation_ledger where order_id=allocation) <> 2
    or not exists (select from netbridge.simulation_ledger where order_id=allocation and event='release' and amount_kobo=10000)
    then raise exception 'expected one reserve and one exact release'; end if;

  update netbridge.simulated_data_quotes set expires_at=clock_timestamp()+interval '1 minute' where id=quote_id;
  update netbridge.simulated_data_observations set observed_at=clock_timestamp();
  insert into netbridge.call_activations(caller_id,recipient_id,request_key)
    values(caller,recipient,gen_random_uuid()) returning id into invitation;
  if netbridge.allocate_simulated_call_data(invitation) <> 'RESERVED' then raise exception 'second fixture reservation failed'; end if;
  select order_id into allocation from netbridge.call_activations where id=invitation;
  update netbridge.simulation_recipients set revoked_at=clock_timestamp() where user_id=recipient;
  perform netbridge.process_communication_queue();
  if (select state from netbridge.simulation_orders where id=allocation) is distinct from 'failed'
    or not exists (select from netbridge.simulation_ledger where order_id=allocation and event='release' and amount_kobo=10000)
    then raise exception 'revocation after reservation did not release'; end if;
  update netbridge.simulation_recipients set revoked_at=null where user_id=recipient;
end
$$;
select 'PASSED' as phase6_rejection_and_lifecycle;
