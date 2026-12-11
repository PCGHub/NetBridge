-- Test with the two accounts and orders from the identity fixture, before rollback.
reset role;
insert into netbridge.voicebridge_simulation_read_keys (issuer, key_bytes)
values ('https://voicebridge.example/auth/v1', decode(repeat('aa',32),'hex'));

do $$
declare
  issuer constant text := 'https://voicebridge.example/auth/v1';
  owner_subject constant uuid := '79000000-0000-4000-8001-000000000002';
  other_subject constant uuid := '79000000-0000-4000-8001-000000000001';
  own_order constant uuid := '79000000-0000-4000-8002-000000000002';
  other_order constant uuid := '79000000-0000-4000-8002-000000000001';
  expiry bigint := floor(extract(epoch from clock_timestamp())) + 20;
  signature text;
  other_order_signature text;
begin
  signature := encode(extensions.hmac(convert_to(concat_ws(chr(10), 'netbridge-simulation-read-v1',
    issuer, owner_subject::text, own_order::text, expiry::text),'UTF8'),decode(repeat('aa',32),'hex'),'sha256'),'hex');
  other_order_signature := encode(extensions.hmac(convert_to(concat_ws(chr(10), 'netbridge-simulation-read-v1',
    issuer, owner_subject::text, other_order::text, expiry::text),'UTF8'),decode(repeat('aa',32),'hex'),'sha256'),'hex');
  set local role anon;
  if (select product_id from public.netbridge_verify_voicebridge_simulation_read(issuer,owner_subject,own_order,expiry,signature))
      is distinct from 'sim-glo-100'
    or exists (select from public.netbridge_verify_voicebridge_simulation_read(issuer,owner_subject,other_order,expiry,other_order_signature))
    or exists (select from public.netbridge_verify_voicebridge_simulation_read(issuer,other_subject,own_order,expiry,signature))
    or exists (select from public.netbridge_verify_voicebridge_simulation_read(issuer,owner_subject,own_order,expiry,repeat('0',64)))
    or exists (select from public.netbridge_verify_voicebridge_simulation_read(issuer,owner_subject,own_order,expiry-60,signature)) then
    raise exception 'Signed connectivity record scope failed';
  end if;
end $$;
