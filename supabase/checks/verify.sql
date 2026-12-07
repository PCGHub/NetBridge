-- Run after migration and before enabling the simulation wallet.
-- This check reads catalog metadata and the two safety switches only.
begin read only;

do $$
declare
  client name;
begin
  if (select count(*) from pg_tables where schemaname = 'netbridge') < 21 or exists (
    select from pg_tables where schemaname = 'netbridge' and not rowsecurity
  ) then
    raise exception 'Expected at least 21 NetBridge tables with RLS enabled';
  end if;

  foreach client in array array['anon', 'authenticated']::name[] loop
    if has_schema_privilege(client, 'netbridge', 'USAGE,CREATE') or exists (
      select from pg_tables where schemaname = 'netbridge'
        and has_table_privilege(client, format('%I.%I', schemaname, tablename),
          'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    ) then
      raise exception 'Unexpected private schema or table grant for %', client;
    end if;
    if exists (
      select from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'netbridge' and has_function_privilege(client, p.oid, 'EXECUTE')
    ) then
      raise exception 'Unexpected private function grant for %', client;
    end if;
  end loop;

  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.oid in ('public.netbridge_simulation_account_summary()'::regprocedure,
                    'public.netbridge_request_simulation(text,text)'::regprocedure)
    and p.prosecdef and p.proconfig @> array['search_path=pg_catalog']
    and not has_function_privilege('anon', p.oid, 'EXECUTE')
    and has_function_privilege('authenticated', p.oid, 'EXECUTE')) <> 2 then
    raise exception 'Public reservation or summary RPC has unexpected security settings';
  end if;

  if (select count(*) from pg_index where indisvalid and indexrelid in (
    'netbridge.simulation_orders_queue'::regclass,
    'netbridge.simulation_orders_user_recent'::regclass,
    'netbridge.simulation_orders_settlement'::regclass,
    'netbridge.simulation_ledger_single_settlement'::regclass
  )) <> 4 then
    raise exception 'Missing or invalid simulation indexes';
  end if;

  if not exists (
    select from pg_roles where rolname = 'netbridge_simulation_worker' and not rolcanlogin
  ) or not has_function_privilege('netbridge_simulation_worker', 'netbridge.process_simulation()', 'EXECUTE')
    or has_function_privilege('netbridge_simulation_worker', 'netbridge.reserve_simulation(uuid,text,text,text)', 'EXECUTE')
    or has_function_privilege('netbridge_simulation_worker', 'netbridge.settle_simulation(uuid,text)', 'EXECUTE')
    or exists (select from pg_tables where schemaname = 'netbridge'
      and has_table_privilege('netbridge_simulation_worker', format('%I.%I', schemaname, tablename),
        'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) then
    raise exception 'Unexpected simulation worker privileges';
  end if;

  if not exists (select from netbridge.simulation_wallet where singleton and not enabled and not api_enabled) then
    raise exception 'Both simulation wallet switches must be off immediately after setup';
  end if;

  if exists (select from netbridge.providers where enabled and environment = 'live') then
    raise exception 'NetBridge live provider is enabled';
  end if;
end
$$;

select
  (select count(*) from pg_tables where schemaname = 'netbridge') as tables_with_rls,
  (select count(*) from pg_indexes where schemaname = 'netbridge') as indexes,
  (select count(*) from pg_policies where schemaname = 'netbridge' and roles && array['public','anon','authenticated','service_role']::name[]) as direct_client_policies,
  'PASSED' as netbridge_catalog_check;

commit;
