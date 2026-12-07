-- Disposable policy, lifecycle and reconciliation checks. All changes roll back.
begin;
truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations,
  netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;
delete from netbridge.call_presence;
delete from netbridge.simulated_data_observations;
delete from netbridge.simulated_data_quotes;
update netbridge.simulation_wallet set enabled=true, api_enabled=true, communication_paused=false,
  budget_kobo=100000, daily_cap_kobo=100000, monthly_cap_kobo=100000, cooldown_seconds=0;
update netbridge.eligibility set enabled=true, daily_limit_kobo=100000, monthly_limit_kobo=100000;
update netbridge.simulation_recipients set revoked_at=null, consent_until=clock_timestamp()+interval '5 minutes';

do $$
declare
  caller uuid := '00000000-0000-0000-0000-000000000001';
  recipient uuid := '00000000-0000-0000-0000-000000000002';
  other_caller uuid := '00000000-0000-0000-0000-000000000003';
  invite uuid;
  request uuid;
  allocation uuid;
  scenario_name text;
  expected text;
  polls integer;
  order_row netbridge.simulation_orders;
begin
  if has_any_column_privilege('authenticated','netbridge.simulated_data_quotes','INSERT,UPDATE')
    or has_any_column_privilege('authenticated','netbridge.simulated_data_observations','INSERT,UPDATE')
    or has_function_privilege('netbridge_call_cleanup','netbridge.process_simulation()','EXECUTE')
    then raise exception 'Untrusted scenario, evidence or spending access'; end if;
  insert into netbridge.simulated_data_observations values (recipient,'MTN','data_unavailable',0,clock_timestamp());
  insert into netbridge.simulated_data_quotes(product_id,carrier,coverage,amount_kobo,expires_at)
    values ('sim-mtn-100','MTN','unrestricted',10000,clock_timestamp()+interval '5 minutes');

  foreach scenario_name in array array['delay','failure','uncertain','uncertain'] loop
    expected := case when scenario_name='delay' then 'delivered' when scenario_name='failure' then 'failed'
      when exists (select from netbridge.simulation_orders where scenario='uncertain') then null else 'failed' end;
    update netbridge.simulated_data_quotes
      set delivery_scenario=scenario_name, requery_outcome=expected, requery_after=2;
    request := gen_random_uuid();
    perform set_config('request.jwt.claim.sub',caller::text,true);
    if public.netbridge_call_action('invite',recipient,request)<>'OK'
      or public.netbridge_call_action('invite',recipient,request)<>'OK'
      then raise exception 'Invitation was not idempotent'; end if;
    select id, order_id into strict invite, allocation from netbridge.call_activations where request_key=request;
    order_row := netbridge.process_simulation();
    if order_row.id is distinct from allocation or order_row.call_dispatched_at is null then
      raise exception 'Original simulated dispatch missing';
    end if;
    if scenario_name='failure' then
      if order_row.state<>'failed' or not exists (
        select from netbridge.simulation_ledger where order_id=allocation and event='release'
      ) then raise exception 'Explicit failure did not release'; end if;
      perform public.netbridge_call_action('cancel',invite);
      continue;
    end if;
    if order_row.state <> (case when scenario_name='delay' then 'pending' else 'unknown' end)
      or (select count(*) from netbridge.simulation_ledger where order_id=allocation)<>1
      then raise exception 'Dispatched order settled before a definitive outcome'; end if;
    if (netbridge.process_simulation()).id is not null then raise exception 'Backoff was ignored'; end if;

    if scenario_name='delay' then
      update netbridge.call_activations set expires_at=clock_timestamp()-interval '1 second' where id=invite;
      perform netbridge.expire_call_activations();
    else
      perform public.netbridge_call_action('cancel',invite);
    end if;
    if (select count(*) from netbridge.simulation_ledger where order_id=allocation)<>1
      then raise exception 'Terminal invitation released outstanding delivery'; end if;

    perform set_config('request.jwt.claim.sub',other_caller::text,true);
    request := gen_random_uuid();
    if scenario_name <> 'delay' then
      if public.netbridge_call_action('invite',recipient,request)<>'OK' then raise exception 'Duplicate exposure invite'; end if;
      if exists (select from netbridge.call_activations where request_key=request and order_id is not null)
        then raise exception 'A second caller allocated during uncertainty'; end if;
      perform public.netbridge_call_action('cancel',(select id from netbridge.call_activations where request_key=request));
    end if;
    update netbridge.simulation_recipients set revoked_at=clock_timestamp() where user_id=recipient;
    update netbridge.simulation_wallet set enabled=false,api_enabled=false;
    for polls in 1..(case when expected is null then 4 else 2 end) loop
      update netbridge.simulation_orders set ready_at=clock_timestamp() where id=allocation;
      order_row := netbridge.process_simulation();
      if order_row.id is distinct from allocation or order_row.call_requery_attempts<>polls
        then raise exception 'Requery changed reference or attempt count'; end if;
      if polls=1 and order_row.state<>'unknown' then raise exception 'Early final settlement'; end if;
    end loop;
    if order_row.state<>coalesce(expected,'unknown') then raise exception 'Unexpected reconciliation result'; end if;
    update netbridge.simulation_orders set ready_at=clock_timestamp() where id=allocation;
    if (netbridge.process_simulation()).id is not null then raise exception 'Requery exceeded its bound'; end if;
    if (select count(*) from netbridge.simulation_ledger where order_id=allocation)
      <> (case when expected is null then 1 else 2 end) then raise exception 'Ledger settled more than once'; end if;
    if expected is not null and not exists (select from netbridge.simulation_ledger
      where order_id=allocation and amount_kobo=10000 and event=case when expected='delivered' then 'capture' else 'release' end)
      then raise exception 'Incorrect late settlement'; end if;
    if exists (select from netbridge.call_presence where user_id=recipient)
      then raise exception 'Delivery asserted presence'; end if;
    perform set_config('request.jwt.claim.sub',recipient::text,true);
    perform public.netbridge_call_action('presence');
    if public.netbridge_call_action('accept',invite) not in ('DENIED','EXPIRED')
      then raise exception 'Late delivery reopened the call'; end if;
    delete from netbridge.call_presence where user_id=recipient;
    update netbridge.simulation_recipients set revoked_at=null where user_id=recipient;
    update netbridge.simulation_wallet set enabled=true,api_enabled=true;
  end loop;
  -- A definitive result after the automatic budget still uses the original
  -- private settlement primitive. It does not retry dispatch or revive a call.
  perform netbridge.settle_simulation(allocation,'delivered');
  perform netbridge.settle_simulation(allocation,'delivered');
  if (select count(*) from netbridge.simulation_ledger where order_id=allocation)<>2
    or (select cancelled_at is null or accepted_at is not null from netbridge.call_activations where id=invite)
    then raise exception 'Operator settlement changed a terminal call or duplicated capture'; end if;
end
$$;
rollback;
select 'PASSED' as phase8d_simulated_reconciliation;
