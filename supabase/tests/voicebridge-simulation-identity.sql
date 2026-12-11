-- Run against a disposable database with the simulation and identity migrations.
begin;
insert into auth.users (id) values
  ('79000000-0000-4000-8000-000000000001'),
  ('79000000-0000-4000-8000-000000000002');
insert into netbridge.voicebridge_simulation_identities (issuer, subject, netbridge_user_id) values
  ('https://voicebridge.example/auth/v1','79000000-0000-4000-8001-000000000001','79000000-0000-4000-8000-000000000001'),
  ('https://voicebridge.example/auth/v1','79000000-0000-4000-8001-000000000002','79000000-0000-4000-8000-000000000002');
insert into netbridge.simulation_orders (id, user_id, request_key, product_id, amount_kobo, scenario) values
  ('79000000-0000-4000-8002-000000000001','79000000-0000-4000-8000-000000000001','voicebridge-fixture-1','sim-mtn-100',100,'success'),
  ('79000000-0000-4000-8002-000000000002','79000000-0000-4000-8000-000000000002','voicebridge-fixture-2','sim-glo-100',100,'delay');

do $$
declare
  rpc constant text := 'public.netbridge_read_voicebridge_simulation_order(text,uuid,uuid)';
begin
  if has_function_privilege('anon',rpc,'execute') or has_function_privilege('authenticated',rpc,'execute')
      or not has_function_privilege('service_role',rpc,'execute')
      or has_table_privilege('service_role','netbridge.voicebridge_simulation_identities','insert') then
    raise exception 'Unexpected bridge privileges';
  end if;
end $$;

set local role service_role;
do $$
declare
  issuer constant text := 'https://voicebridge.example/auth/v1';
  first_customer constant uuid := '79000000-0000-4000-8001-000000000001';
  second_customer constant uuid := '79000000-0000-4000-8001-000000000002';
  first_order constant uuid := '79000000-0000-4000-8002-000000000001';
  second_order constant uuid := '79000000-0000-4000-8002-000000000002';
begin
  if (select product_id from public.netbridge_read_voicebridge_simulation_order(issuer,first_customer,first_order)) is distinct from 'sim-mtn-100'
    or (select product_id from public.netbridge_read_voicebridge_simulation_order(issuer,second_customer,second_order)) is distinct from 'sim-glo-100'
    or exists (select from public.netbridge_read_voicebridge_simulation_order(issuer,second_customer,first_order))
    or exists (select from public.netbridge_read_voicebridge_simulation_order(issuer,first_customer,second_order))
    or exists (select from public.netbridge_read_voicebridge_simulation_order('https://foreign.example/auth/v1',first_customer,first_order)) then
    raise exception 'Simulation order ownership check failed';
  end if;
end $$;

reset role;
update netbridge.voicebridge_simulation_identities set revoked_at=now()
  where subject='79000000-0000-4000-8001-000000000001';
set local role service_role;
do $$ begin
  if exists (select from public.netbridge_read_voicebridge_simulation_order(
    'https://voicebridge.example/auth/v1',
    '79000000-0000-4000-8001-000000000001','79000000-0000-4000-8002-000000000001')) then
    raise exception 'Revoked identity retained access';
  end if;
end $$;
rollback;
