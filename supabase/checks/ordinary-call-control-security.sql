-- Catalog-only acceptance. Call with psql -v cleanup_login=<dedicated login>.
begin read only;
select set_config('netbridge.review_cleanup_login', :'cleanup_login', true);

do $$
declare
  worker name := current_setting('netbridge.review_cleanup_login');
  cleanup name := 'netbridge_call_cleanup';
  routine record;
  caller name;
begin
  if not exists (select from pg_roles where rolname=worker and rolcanlogin
    and rolinherit and not (rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls))
    then raise exception 'Cleanup login attributes are unsafe'; end if;
  if not exists (
    select from pg_auth_members m join pg_roles r on r.oid=m.roleid
    where m.member=to_regrole(worker::text) and r.rolname=cleanup
      and m.inherit_option and not m.set_option and not m.admin_option
  ) or exists (
    select from pg_auth_members m where m.member=to_regrole(worker::text) and m.roleid<>to_regrole(cleanup::text)
  ) or exists (select from pg_auth_members where member=to_regrole(cleanup::text))
    or exists (select from pg_auth_members where roleid=to_regrole(cleanup::text) and member<>to_regrole(worker::text))
    then raise exception 'Expected exactly one dedicated cleanup login and one inherited grant'; end if;

  for routine in select * from (values
    ('netbridge.terminate_calls_on_pause()'::regprocedure,'netbridge_call_pause_owner'),
    ('public.netbridge_claim_media_room(uuid)'::regprocedure,'netbridge_call_claim_owner'),
    ('netbridge.claim_call_cleanup_lease(uuid,boolean)'::regprocedure,'netbridge_call_lease_owner'),
    ('netbridge.terminal_call_rooms(uuid,uuid[])'::regprocedure,'netbridge_call_lease_owner'),
    ('netbridge.report_call_cleanup_health(uuid,boolean)'::regprocedure,'netbridge_call_lease_owner')
  ) as expected(signature, owner_name) loop
    if not exists (select from pg_proc p join pg_roles r on r.oid=p.proowner
      where p.oid=routine.signature and r.rolname=routine.owner_name and p.prosecdef
        and p.proconfig @> array['search_path=pg_catalog, pg_temp']
        and not (r.rolcanlogin or r.rolsuper or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolbypassrls)
        and not has_schema_privilege(r.oid,'netbridge','CREATE')
        and not has_schema_privilege(r.oid,'public','CREATE'))
      then raise exception 'Unexpected definer configuration for %', routine.signature; end if;
    foreach caller in array array['anon','service_role','authenticated']::name[] loop
      if has_function_privilege(caller,routine.signature,'EXECUTE') is distinct from
        (caller='authenticated' and routine.owner_name='netbridge_call_claim_owner')
        then raise exception 'Unexpected API routine grant for % and %', caller, routine.signature; end if;
    end loop;
  end loop;

  foreach caller in array array[worker,cleanup] loop
    if has_schema_privilege(caller,'netbridge','CREATE') or has_schema_privilege(caller,'public','CREATE')
      or exists (select from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname in ('netbridge','auth','public') and c.relkind in ('r','p','v','m','f')
          and (has_table_privilege(caller,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
            or has_any_column_privilege(caller,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
      or exists (select from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname in ('netbridge','auth','public')
          and case when c.relkind='S' then has_sequence_privilege(caller,c.oid,'SELECT,USAGE,UPDATE') else false end)
      or exists (select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where (n.nspname='netbridge' or (n.nspname in ('public','auth')
          and has_schema_privilege(caller,n.oid,'USAGE') and (p.prosecdef or p.proname like 'netbridge_%')))
          and has_function_privilege(caller,p.oid,'EXECUTE')
          and p.oid not in ('netbridge.claim_call_cleanup_lease(uuid,boolean)'::regprocedure,
                            'netbridge.terminal_call_rooms(uuid,uuid[])'::regprocedure,
                            'netbridge.report_call_cleanup_health(uuid,boolean)'::regprocedure))
      then raise exception 'Cleanup role % has access outside its approved RPCs', caller; end if;
    if not has_function_privilege(caller,'netbridge.claim_call_cleanup_lease(uuid,boolean)','EXECUTE')
      or not has_function_privilege(caller,'netbridge.terminal_call_rooms(uuid,uuid[])','EXECUTE')
      or not has_function_privilege(caller,'netbridge.report_call_cleanup_health(uuid,boolean)','EXECUTE')
      then raise exception 'Cleanup role % cannot run all approved RPCs', caller; end if;
  end loop;
  if not exists (select from pg_class where oid='netbridge.call_cleanup_lease'::regclass
      and relrowsecurity and relforcerowsecurity)
    or exists (select from pg_policies where schemaname='netbridge'
      and tablename in ('call_cleanup_lease','call_activations','audit_logs')
      and roles && array['public','anon','authenticated','service_role','netbridge_call_cleanup',worker]::name[])
    then raise exception 'Unexpected call security RLS configuration'; end if;
end
$$;
select 'PASSED' as managed_call_security_catalog;
rollback;
