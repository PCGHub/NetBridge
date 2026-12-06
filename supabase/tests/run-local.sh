#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
bash supabase/tests/verify-staging.sh
db=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-bookworm -c listen_addresses='')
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
for migration in supabase/migrations/*.sql; do sql < "$migration"; done
for migration in supabase/local-migrations/*.sql; do sql < "$migration"; done
sql < supabase/checks/verify.sql
sql < supabase/checks/advisor-hardening.sql
sql -c 'create table public.rls_trigger_probe (id integer);'
test "$(sql -Atc "select relrowsecurity from pg_class where oid = 'public.rls_trigger_probe'::regclass")" = t
sql < supabase/tests/simulation.sql

# Hold the wallet lock in one database session while a different actor races it.
output=$(mktemp)
trap 'rm -f "$output"; docker stop "$db" >/dev/null' EXIT
sql -c "begin; select netbridge.reserve_simulation('00000000-0000-0000-0000-000000000001','race-first-key-001','sim-mtn-100','success'); select pg_sleep(2); commit;" &
first=$!
sleep 0.5
if sql -c "select netbridge.reserve_simulation('00000000-0000-0000-0000-000000000002','race-other-key-001','sim-mtn-100','success');" >"$output" 2>&1; then
  echo 'Expected one concurrent reservation to fail' >&2
  exit 1
fi
wait "$first"
grep -q SIMULATION_LIMIT "$output"
test "$(sql -Atc "select count(*) from netbridge.simulation_ledger where event = 'reserve'")" = 1
echo 'PostgreSQL simulation, RLS, shutdown, idempotency, retry and concurrent budget checks passed'

# An older repeatable-read snapshot cannot bypass the wallet lock.
sql -c 'truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations, netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;'
worker_log=$(mktemp)
trap 'rm -f "$output" "$worker_log"; docker stop "$db" >/dev/null' EXIT
sql >"$worker_log" 2>&1 <<'SQL' &
\set VERBOSITY verbose
begin isolation level repeatable read;
select count(*) from netbridge.simulation_orders;
select pg_sleep(3) /* stale-wallet-snapshot */;
select netbridge.reserve_simulation('00000000-0000-0000-0000-000000000002','stale-other-key-001','sim-mtn-100','success');
commit;
SQL
stale=$!
active=
for attempt in $(seq 1 25); do
  active=$(sql -Atc "select count(*) from pg_stat_activity where pid <> pg_backend_pid() and query like '%/* stale-wallet-snapshot */%' and wait_event = 'PgSleep'")
  if [[ $active == 1 ]]; then break; fi
  sleep 0.1
done
test "$active" = 1
sql -c "select netbridge.reserve_simulation('00000000-0000-0000-0000-000000000001','stale-first-key-001','sim-mtn-100','success');"
if wait "$stale"; then
  echo 'Expected the stale snapshot to fail serialization' >&2
  exit 1
fi
grep -q 40001 "$worker_log"
test "$(sql -Atc "select count(*) from netbridge.simulation_ledger where event = 'reserve'")" = 1
echo 'Stale repeatable-read snapshot rejected'

sql -c "create role netbridge_worker_fixture login in role netbridge_simulation_worker; truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations, netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;"
sql -c "select netbridge.reserve_simulation('00000000-0000-0000-0000-000000000001','worker-cli-key-001','sim-mtn-100','success');"
docker exec -i -e PGHOST=/var/run/postgresql -e PGDATABASE=postgres -e PGUSER=netbridge_worker_fixture \
  -e NETBRIDGE_SIMULATION_WORKER_ENABLED=true "$db" bash -s -- --once < scripts/run-simulation-worker.sh
test "$(sql -Atc "select state from netbridge.simulation_orders where request_key = 'worker-cli-key-001'")" = delivered
echo 'Least-privilege worker command processed a durable queued order'

sql < supabase/tests/reservation-api.sql
sql < supabase/tests/recipient-controls.sql

sql < supabase/tests/communication.sql

sql < supabase/tests/vtpass.sql

sql < supabase/tests/phase6.sql

sql <<'SQL'
truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations,
  netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;
update netbridge.simulation_wallet set budget_kobo=10000;
insert into netbridge.simulated_data_quotes(product_id,carrier,coverage,amount_kobo,expires_at)
  values ('sim-glo-100','GLO','unrestricted',10000,clock_timestamp()+interval '5 minutes');
insert into netbridge.simulated_data_observations
  select id,'GLO','data_unavailable',0,clock_timestamp() from auth.users
    where id in ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003')
  on conflict (user_id) do update set carrier=excluded.carrier, connectivity=excluded.connectivity,
    balance_mb=excluded.balance_mb, observed_at=excluded.observed_at;
SQL
phase6_invite() {
  sql -Atc "set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001'; select public.netbridge_call_action('invite','$1','$2');"
}
phase6_invite 00000000-0000-0000-0000-000000000002 00000000-0000-0000-0000-000000000061 >"$output" &
phase6_first=$!
phase6_invite 00000000-0000-0000-0000-000000000002 00000000-0000-0000-0000-000000000061 >"$worker_log" &
phase6_duplicate=$!
phase6_invite 00000000-0000-0000-0000-000000000003 00000000-0000-0000-0000-000000000062 | grep -qx OK
wait "$phase6_first"
wait "$phase6_duplicate"
grep -qx OK "$output"
grep -qx OK "$worker_log"
test "$(sql -Atc 'select count(*) from netbridge.call_activations')" = 2
test "$(sql -Atc "select count(*) from netbridge.simulation_ledger where event='reserve' and amount_kobo=10000")" = 1
test "$(sql -Atc 'select count(*) from netbridge.simulation_orders')" = 1
docker exec -i -e PGHOST=/var/run/postgresql -e PGDATABASE=postgres -e PGUSER=netbridge_worker_fixture \
  -e NETBRIDGE_SIMULATION_WORKER_ENABLED=true "$db" bash -s -- --once < scripts/run-simulation-worker.sh
test "$(sql -Atc "select count(*) from netbridge.simulation_ledger where event='capture' and amount_kobo=10000")" = 1
echo 'Phase 6 concurrent invitations, duplicate delivery and budget verified'
