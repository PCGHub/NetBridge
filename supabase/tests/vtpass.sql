truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations, netbridge.vtpass_sandbox_attempts;
update netbridge.simulation_wallet set enabled = true, api_enabled = true, vtpass_enabled = false,
  vtpass_cap_kobo = 15000, budget_kobo = 100000, daily_cap_kobo = 100000, monthly_cap_kobo = 100000, cooldown_seconds = 0;
update auth.users set raw_app_meta_data = '{"role":"admin"}'::jsonb where id::text like '%000001';
update netbridge.verified_numbers set verified_at = now();
update netbridge.simulation_recipients set revoked_at = null, consent_until = now() + interval '1 day';
update netbridge.eligibility set daily_limit_kobo = 50000, monthly_limit_kobo = 50000;

do $$
declare admin uuid := '00000000-0000-0000-0000-000000000001';
begin
  if has_function_privilege('authenticated',
    'public.netbridge_vtpass_acceptance(text,uuid,uuid,uuid,text,bigint,text,text,integer)', 'EXECUTE') then
    raise exception 'authenticated caller can forge server-side quotes'; end if;
  if public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>'00000000-0000-0000-0000-000000000041',
    bundle=>'vtpass-mtn-data:mtn-100',price_kobo=>12500,external_ref=>'202612051200'||repeat('a',32))->>'code' <> 'DISABLED'
    then raise exception 'default-off gate'; end if;
end
$$;

update netbridge.simulation_wallet set vtpass_enabled = true;
do $$
<<vtpass_test>>
declare
  admin uuid := '00000000-0000-0000-0000-000000000001';
  outsider uuid := '00000000-0000-0000-0000-000000000002';
  request uuid := '00000000-0000-0000-0000-000000000041';
  ref text := '202612051200'||repeat('a',32);
  claimed jsonb;
  order_id uuid;
begin
  claimed := public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>request,
    bundle=>'vtpass-mtn-data:mtn-100',price_kobo=>12500,external_ref=>ref);
  if claimed->>'code' <> 'CLAIMED' then raise exception 'purchase was not claimed'; end if;
  order_id := (claimed->>'id')::uuid;
  if public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>request,
    bundle=>'vtpass-mtn-data:mtn-100',price_kobo=>12500,external_ref=>ref)->>'code' <> 'EXISTING'
    then raise exception 'duplicate purchase claim'; end if;
  if public.netbridge_vtpass_acceptance('claim_purchase',admin,request_id=>'00000000-0000-0000-0000-000000000042',
    bundle=>'vtpass-glo-data:glo-100',price_kobo=>3000,external_ref=>'202612051200'||repeat('b',32))->>'code' <> 'LIMIT'
    then raise exception 'sandbox cap allowed second reservation'; end if;
  if public.netbridge_vtpass_acceptance('claim_requery',outsider,target=>order_id)->>'code' <> 'DENIED'
    then raise exception 'non-admin requery'; end if;
  if (netbridge.process_simulation()).id is not null
    then raise exception 'simulation worker selected sandbox order'; end if;
  if public.netbridge_vtpass_acceptance('record',admin,target=>order_id,observed=>'failed',attempt_number=>0)->>'code' <> 'INVALID'
    then raise exception 'failed response released before requery'; end if;
  if public.netbridge_vtpass_acceptance('record',admin,target=>order_id,observed=>'delivered',attempt_number=>0)->>'code' <> 'INVALID'
    then raise exception 'purchase response captured before requery'; end if;
  if public.netbridge_vtpass_acceptance('claim_requery',admin,target=>order_id)->>'code' <> 'REQUERY_WAIT'
    then raise exception 'requery backoff bypassed'; end if;
  update netbridge.vtpass_sandbox_attempts set requery_after = clock_timestamp() - interval '1 second';
  claimed := public.netbridge_vtpass_acceptance('claim_requery',admin,target=>order_id);
  if claimed->>'reference' <> ref or (claimed->>'attemptNumber')::integer <> 1
    then raise exception 'wrong durable reference'; end if;
  if public.netbridge_vtpass_acceptance('record',admin,target=>order_id,observed=>'delivered',attempt_number=>0)->>'code' <> 'INVALID'
    then raise exception 'stale result settled order'; end if;
  if public.netbridge_vtpass_acceptance('record',admin,target=>order_id,observed=>'delivered',attempt_number=>1)->>'code' <> 'RECORDED'
    then raise exception 'matched verification did not settle'; end if;
  if (select count(*) from netbridge.simulation_ledger l where l.order_id = vtpass_test.order_id
      and l.amount_kobo=12500 and l.event in ('reserve','capture')) <> 2
    then raise exception 'expected one matching reserve and capture'; end if;
end
$$;
select 'PASSED' as vtpass_acceptance_checks;
