# Sourced by disposable test runners from the repository root.
db=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-bookworm -c "listen_addresses=${NETBRIDGE_FIXTURE_LISTEN:-}")
trap 'docker stop "$db" >/dev/null' EXIT
sql() { docker exec -i "$db" psql -X -U postgres -v ON_ERROR_STOP=1 "$@"; }
ready=false
for attempt in $(seq 1 60); do
  # The image starts a temporary PostgreSQL server while initializing the database.
  if docker exec "$db" sh -c '[ "$(cat /proc/1/comm)" = postgres ] && pg_isready -U postgres' >/dev/null; then
    ready=true
    break
  fi
  if [[ $(docker inspect --format '{{.State.Running}}' "$db" 2>/dev/null) != true ]]; then break; fi
  sleep 1
done
if [[ $ready != true ]]; then
  docker logs --tail 30 "$db" >&2 || true
  exit 1
fi
sql <<'SQL'
create role anon;
create role authenticated;
create role service_role;
-- Supabase installs pgcrypto outside public and limits access to its schema.
create schema extensions;
create extension pgcrypto with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
create schema auth;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), phone text, phone_confirmed_at timestamptz, raw_app_meta_data jsonb);
create function auth.uid() returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable
as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
create function public.rls_auto_enable() returns event_trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if to_regclass('public.rls_trigger_probe') is not null then
    alter table public.rls_trigger_probe enable row level security;
  end if;
end
$$;
create event trigger rls_fixture on ddl_command_end when tag in ('CREATE TABLE')
execute function public.rls_auto_enable();
SQL
sql < supabase/checks/preflight.sql
for migration in supabase/migrations/*.sql; do
  if [[ ${NETBRIDGE_FIXTURE_HOSTED_BASELINE:-false} == true && $migration == *_vtpass_isolated_recipient.sql ]]; then
    continue
  fi
  sql < "$migration"
done
if [[ ${NETBRIDGE_FIXTURE_HOSTED_BASELINE:-false} != true ]]; then
  for migration in supabase/local-migrations/*.sql; do sql < "$migration"; done
fi
