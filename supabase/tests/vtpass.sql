truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations,
  netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;
insert into netbridge.vtpass_acceptance_window(reviewed_variation) values ('fixture-airtel-25');
update netbridge.simulation_wallet set enabled = true, api_enabled = true, vtpass_enabled = false,
  vtpass_cap_kobo = 5000, budget_kobo = 100000, daily_cap_kobo = 100000, monthly_cap_kobo = 100000, cooldown_seconds = 0;
update auth.users set email = 'victor@pcgh.online', raw_app_meta_data = '{"role":"admin"}'::jsonb
where id::text like '%000001';
update auth.users set email = 'another@example.test', raw_app_meta_data = '{"role":"admin"}'::jsonb
where id::text like '%000002';
delete from netbridge.simulation_recipients where user_id::text like '%000001';
delete from netbridge.verified_numbers where user_id::text like '%000001';
update netbridge.eligibility set daily_limit_kobo = 50000, monthly_limit_kobo = 50000;

do $$
begin
  if has_function_privilege('authenticated', 'public.netbridge_vtpass_acceptance(text,uuid,uuid,uuid,text,bigint,text,text,integer)', 'EXECUTE')
    or has_function_privilege('service_role', 'netbridge.netbridge_vtpass_acceptance(text,uuid,uuid,uuid,text,bigint,text,text,integer)', 'EXECUTE')
    or has_function_privilege('anon', 'public.netbridge_vtpass_consent(text,boolean)', 'EXECUTE')
    then raise exception 'unexpected sandbox execution grant'; end if;
end
$$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
set request.jwt.claims = '{"aal":"aal1"}';
do $$
begin
  if public.netbridge_vtpass_consent('enroll',true)->>'code' <> 'DENIED' then raise exception 'AAL1 enrollment'; end if;
end
$$;
set request.jwt.claims = '{"aal":"aal2"}';
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if public.netbridge_vtpass_consent('enroll',true)->>'code' <> 'DENIED' then raise exception 'undesignated admin enrollment'; end if;
end
$$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  if public.netbridge_vtpass_consent('enroll',false)->>'code' <> 'CONSENT_REQUIRED' then raise exception 'implicit consent'; end if;
  if public.netbridge_vtpass_consent('enroll',true)->>'recipient' <> '08011111111' then raise exception 'enrollment failed'; end if;
  if public.netbridge_vtpass_consent('revoke')->>'active' <> 'false' then raise exception 'revocation failed'; end if;
end
$$;
reset role;

do $$
declare admin uuid := '00000000-0000-0000-0000-000000000001';
begin
  if public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>'00000000-0000-0000-0000-000000000041',
    bundle=>'vtpass-airtel-data:fixture-airtel-25',price_kobo=>4999,external_ref=>'202612052315'||repeat('a',32))->>'code' <> 'DISABLED'
    then raise exception 'default-off gate'; end if;
end
$$;
update netbridge.simulation_wallet set vtpass_enabled = true;

do $$
<<sandbox_test>>
declare
  admin uuid := '00000000-0000-0000-0000-000000000001';
  request uuid := '00000000-0000-0000-0000-000000000041';
  ref text := '202612052315'||repeat('a',32);
  claimed jsonb;
  order_id uuid;
begin
  if public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>request,
    bundle=>'vtpass-airtel-data:fixture-airtel-25',price_kobo=>4999,external_ref=>ref)->>'code' <> 'CONSENT_REQUIRED'
    then raise exception 'revoked consent accepted'; end if;
  perform public.netbridge_vtpass_consent('enroll',true);
  if public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>request,
    bundle=>'vtpass-airtel-data:fixture-airtel-25',price_kobo=>5000,external_ref=>ref)->>'code' <> 'QUOTE_CHANGED'
    or public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>request,
    bundle=>'vtpass-airtel-data:other',price_kobo=>4999,external_ref=>ref)->>'code' <> 'QUOTE_CHANGED'
    then raise exception 'quote drift accepted'; end if;

  begin
    perform netbridge.reserve_simulation(admin,'regular-fixture-order','sim-mtn-100','success');
    raise exception 'regular phone ownership was bypassed';
  exception when raise_exception then
    if sqlerrm <> 'SIMULATION_DENIED' then raise; end if;
  end;
  claimed := public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>request,
    bundle=>'vtpass-airtel-data:fixture-airtel-25',price_kobo=>4999,external_ref=>ref);
  if claimed->>'code' <> 'CLAIMED' then raise exception 'isolated purchase not claimed'; end if;
  order_id := (claimed->>'id')::uuid;
  if (netbridge.process_simulation()).id is not null then raise exception 'simulator took sandbox attempt'; end if;
  if public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>request,
    bundle=>'vtpass-airtel-data:fixture-airtel-25',price_kobo=>4999,external_ref=>ref)->>'code' <> 'EXISTING'
    then raise exception 'duplicate purchase claim'; end if;
  if public.netbridge_vtpass_acceptance('claim_requery',admin,target=>order_id)->>'code' <> 'REQUERY_WAIT'
    then raise exception 'requery backoff bypassed'; end if;
  update netbridge.vtpass_sandbox_attempts set requery_after = clock_timestamp() - interval '1 second';
  claimed := public.netbridge_vtpass_acceptance('claim_requery',admin,target=>order_id);
  if claimed->>'reference' <> ref or (claimed->>'attemptNumber')::integer <> 1 then raise exception 'wrong reference'; end if;
  if public.netbridge_vtpass_acceptance('record',admin,target=>order_id,observed=>'failed',attempt_number=>1)->>'code' <> 'RECORDED'
    then raise exception 'requery failed to release reservation'; end if;
  if public.netbridge_vtpass_consent('enroll',true)->>'code' <> 'CONSUMED'
    or public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>'00000000-0000-0000-0000-000000000042',
      bundle=>'vtpass-airtel-data:fixture-airtel-25',price_kobo=>4999,external_ref=>'202612052315'||repeat('b',32))->>'code' <> 'CONSUMED'
    then raise exception 'failed attempt reset window'; end if;
  if (select count(*) from netbridge.simulation_ledger l where l.order_id = sandbox_test.order_id
    and l.amount_kobo=4999 and l.event in ('reserve','release')) <> 2
    or exists(select from netbridge.verified_numbers where user_id = admin)
    then raise exception 'sandbox ledger or ordinary phone records changed unexpectedly'; end if;
end
$$;
select 'PASSED' as vtpass_isolated_consent_checks;
