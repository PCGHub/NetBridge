begin read only;

do $$
begin
  if exists (
    select from pg_constraint fk
    join pg_class t on t.oid = fk.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'netbridge' and fk.contype = 'f'
      and not exists (
        select from pg_index i
        where i.indrelid = fk.conrelid and i.indisvalid and i.indisready
          and i.indpred is null and i.indexprs is null
          and i.indnkeyatts >= cardinality(fk.conkey)
          and (select array_agg(k.attnum order by k.ordinality)
               from unnest(i.indkey) with ordinality k(attnum, ordinality)
               where k.ordinality <= cardinality(fk.conkey)) = fk.conkey
      )
  ) then
    raise exception 'NetBridge has a foreign key without a covering leading-column index';
  end if;

  if to_regprocedure('public.rls_auto_enable()') is not null and (
    has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE')
  ) then
    raise exception 'An API role can execute the managed RLS event helper';
  end if;
end
$$;

select 'PASSED' as advisor_hardening_catalog_check;
commit;
