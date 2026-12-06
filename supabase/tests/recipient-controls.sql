do $$
begin
  if has_function_privilege('anon', 'public.netbridge_recipient_controls()', 'EXECUTE')
    or has_function_privilege('anon', 'public.netbridge_update_recipient_controls(text,uuid,text)', 'EXECUTE') then
    raise exception 'Anonymous account controls access';
  end if;
end
$$;

update auth.users set phone = '2348031234569', phone_confirmed_at = now()
where id = '00000000-0000-0000-0000-000000000001';
update auth.users set phone = '2348031234569'
where id = '00000000-0000-0000-0000-000000000002';

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$
declare
  number_id uuid;
  device_id uuid;
  initial_count integer;
begin
  if public.netbridge_update_recipient_controls('sync_phone') <> 'OK' then
    raise exception 'Could not sync confirmed Auth phone';
  end if;
  number_id := (public.netbridge_recipient_controls()->'verifiedNumbers'->0->>'id')::uuid;
  if number_id is null or public.netbridge_recipient_controls()->'verifiedNumbers'->0->>'lastFour' <> '4569'
    or public.netbridge_recipient_controls()::text like '%2348031234569%' then
    raise exception 'Phone is missing, stale, or unmasked';
  end if;
  if public.netbridge_update_recipient_controls('grant_consent', number_id) <> 'OK'
    then raise exception 'Could not grant simulated consent'; end if;
  if public.netbridge_recipient_controls()->'consent'->>'numberId' is distinct from number_id::text
    then raise exception 'Consent was not visible'; end if;
  initial_count := jsonb_array_length(public.netbridge_recipient_controls()->'devices');
  for i in initial_count..9 loop
    if public.netbridge_update_recipient_controls('add_device', null, 'Fixture device') <> 'OK'
      then raise exception 'Could not add profile device label'; end if;
  end loop;
  if public.netbridge_update_recipient_controls('add_device', null, 'Too many devices') <> 'DEVICE_LIMIT'
    then raise exception 'Device cap bypassed'; end if;
  device_id := (public.netbridge_recipient_controls()->'devices'->0->>'id')::uuid;

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
  if public.netbridge_update_recipient_controls('grant_consent', number_id) <> 'DENIED'
    or public.netbridge_update_recipient_controls('revoke_device', device_id) <> 'DENIED'
    or public.netbridge_update_recipient_controls('sync_phone') <> 'PHONE_NOT_VERIFIED'
    or public.netbridge_recipient_controls()->'devices' <> '[]'::jsonb then
    raise exception 'Cross-account or unconfirmed phone control accepted';
  end if;

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
  if public.netbridge_update_recipient_controls('revoke_consent') <> 'OK'
    then raise exception 'Account consent revocation failed'; end if;
  if public.netbridge_recipient_controls()->>'consent' is not null
    then raise exception 'Revoked consent is still visible'; end if;
  if public.netbridge_update_recipient_controls('revoke_device', device_id) <> 'OK'
    then raise exception 'Account device revocation failed'; end if;
  if jsonb_array_length(public.netbridge_recipient_controls()->'devices') <> 9
    then raise exception 'Revoked device is still visible'; end if;
end
$$;
reset role;
select 'PASSED' as recipient_controls_check;
