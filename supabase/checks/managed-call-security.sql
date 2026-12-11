-- Catalog-only acceptance immediately after provisioning, or with the ordinary
-- operations wrapper after the third migration. Supply -v cleanup_login=<login>.
\if :{?ordinary_operations}
\else
  \set ordinary_operations false
\endif
begin read only;
select set_config('netbridge.review_cleanup_login', :'cleanup_login', true),
  set_config('netbridge.review_ordinary_operations', :'ordinary_operations', true);

do $$
declare
  worker name := current_setting('netbridge.review_cleanup_login');
  cleanup name := 'netbridge_call_cleanup';
  ordinary_operations boolean := current_setting('netbridge.review_ordinary_operations')::boolean;
  cleanup_rpcs regprocedure[] := array['netbridge.claim_call_cleanup_lease(uuid,boolean)'::regprocedure,
    'netbridge.terminal_call_rooms(uuid,uuid[])'::regprocedure];
  heartbeat regprocedure := to_regprocedure('netbridge.report_call_cleanup_health(uuid,boolean)');
  routine record;
  caller name;
begin
  if ordinary_operations is distinct from (heartbeat is not null) then
    raise exception 'Cleanup RPC check does not match the migration stage';
  end if;
  if ordinary_operations then cleanup_rpcs := array_append(cleanup_rpcs, heartbeat); end if;

  if not exists (
    select from pg_proc p
    where p.oid='netbridge.call_claim_actor()'::regprocedure
      and p.proowner='postgres'::regrole and p.prosecdef
      and p.proconfig @> array['search_path=pg_catalog, pg_temp']
      and has_function_privilege('netbridge_call_claim_owner',p.oid,'EXECUTE')
      and not has_function_privilege('netbridge_call_claim_owner',p.oid,'EXECUTE WITH GRANT OPTION')
      and not exists (
        select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
        where a.grantee not in (p.proowner,'netbridge_call_claim_owner'::regrole)
      )
  ) then raise exception 'Unexpected claim actor helper grants'; end if;

  if ordinary_operations and not exists (
    select from pg_proc p
    where p.oid=to_regprocedure('public.netbridge_manage_ordinary_calls(text,text)')
      and p.proowner='postgres'::regrole and p.prosecdef
      and p.proconfig @> array['search_path=pg_catalog, pg_temp']
      and has_function_privilege('authenticated',p.oid,'EXECUTE')
      and not has_function_privilege('authenticated',p.oid,'EXECUTE WITH GRANT OPTION')
      and not has_function_privilege('anon',p.oid,'EXECUTE')
      and not has_function_privilege('service_role',p.oid,'EXECUTE')
      and not exists (
        select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
        where a.grantee not in (p.proowner,'authenticated'::regrole)
      )
  ) then raise exception 'Unexpected ordinary-call administrator RPC grants'; end if;

  if not exists (select from pg_roles where rolname=worker and rolcanlogin
    and rolinherit and not (rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls))
    then raise exception 'Cleanup login attributes are unsafe'; end if;
  if not exists (select from pg_roles where rolname=cleanup
    and not (rolcanlogin or rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls))
    then raise exception 'Cleanup group attributes are unsafe'; end if;
  if not exists (
    select from pg_auth_members m join pg_roles r on r.oid=m.roleid
    where m.member=to_regrole(worker::text) and r.rolname=cleanup
      and m.inherit_option and not m.set_option and not m.admin_option
  ) or (select count(*) from pg_auth_members where member=to_regrole(worker::text)) <> 1
  or exists (select from pg_auth_members where member=to_regrole(cleanup::text))
    or exists (
    select from pg_auth_members m
    where m.roleid=to_regrole(cleanup::text) and m.member<>to_regrole(worker::text)
      -- PostgreSQL 16+ gives a non-superuser creator an administrative grant.
      and not (m.member='postgres'::regrole and exists (select from pg_roles r where r.oid=m.grantor and r.rolsuper)
        and m.admin_option and not m.inherit_option and not m.set_option)
  )
    then raise exception 'Expected exactly one dedicated cleanup login and one inherited grant'; end if;

  for routine in select * from (values
    ('netbridge.terminate_calls_on_pause()'::regprocedure,'netbridge_call_pause_owner'),
    ('public.netbridge_claim_media_room(uuid)'::regprocedure,'netbridge_call_claim_owner'),
    ('netbridge.claim_call_cleanup_lease(uuid,boolean)'::regprocedure,'netbridge_call_lease_owner'),
    ('netbridge.terminal_call_rooms(uuid,uuid[])'::regprocedure,'netbridge_call_lease_owner')
  ) as expected(signature, owner_name)
  union all select heartbeat, 'netbridge_call_lease_owner' where ordinary_operations
  loop
    if not exists (select from pg_proc p join pg_roles r on r.oid=p.proowner
      where p.oid=routine.signature and r.rolname=routine.owner_name and p.prosecdef
        and p.proconfig @> array['search_path=pg_catalog, pg_temp']
        and not (r.rolcanlogin or r.rolsuper or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolbypassrls)
        and not exists (select from pg_auth_members m where m.member=r.oid)
        and not exists (select from pg_auth_members m where m.roleid=r.oid and (m.inherit_option or m.set_option))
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
        where (n.nspname='netbridge' or (n.nspname not in ('pg_catalog','information_schema')
          and n.nspname !~ '^pg_(temp|toast)(_|$)'
          and has_schema_privilege(caller,n.oid,'USAGE')))
          and has_function_privilege(caller,p.oid,'EXECUTE')
          and not (p.oid = any(cleanup_rpcs)))
      then raise exception 'Cleanup role % has access outside its approved RPCs', caller; end if;
    if not has_schema_privilege(caller,'netbridge','USAGE')
      or exists (select from unnest(cleanup_rpcs) as approved(rpc)
      where not has_function_privilege(caller, rpc, 'EXECUTE')
        or has_function_privilege(caller, rpc, 'EXECUTE WITH GRANT OPTION'))
      then raise exception 'Cleanup role % lacks restricted execution of an approved RPC', caller; end if;
  end loop;
  if not exists (select from pg_class where oid='netbridge.call_cleanup_lease'::regclass
      and relrowsecurity and relforcerowsecurity)
    or exists (select from pg_policies where schemaname='netbridge'
      and tablename in ('call_cleanup_lease','call_activations','audit_logs')
      and roles && array['public','anon','authenticated','service_role','netbridge_call_cleanup',worker]::name[])
    then raise exception 'Unexpected call security RLS configuration'; end if;
end
$$;
select 'PASSED' as managed_call_security_catalog, case when :'ordinary_operations'::boolean then 3 else 2 end as approved_cleanup_rpcs;
rollback;
