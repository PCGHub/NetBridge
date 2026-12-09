-- Run in NetBridge Dev only after verifying the project ref in Supabase.
-- Results contain capabilities and object presence, without connection information.
select
  current_setting('server_version_num')::integer >= 130000 as supported_postgres,
  to_regclass('auth.users') is not null as auth_users_present,
  to_regprocedure('auth.uid()') is not null as auth_uid_present,
  has_schema_privilege(current_user, 'public', 'CREATE') as can_create_public_functions,
  has_database_privilege(current_user, current_database(), 'CREATE') as can_create_schema,
  (select rolcreaterole or rolsuper from pg_roles where rolname = current_user) as can_create_worker_role,
  exists (select from pg_available_extensions where name = 'pgcrypto') as pgcrypto_available,
  to_regnamespace('netbridge') is not null as netbridge_schema_exists,
  exists (select from pg_roles where rolname = 'netbridge_simulation_worker') as worker_role_exists,
  to_regclass('supabase_migrations.schema_migrations') is not null as migration_history_exists;
