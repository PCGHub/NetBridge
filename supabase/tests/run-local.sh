#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
db=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-bookworm -c listen_addresses='')
trap 'docker stop "$db" >/dev/null' EXIT
sql() { docker exec -i "$db" psql -X -U postgres -v ON_ERROR_STOP=1 "$@"; }
for attempt in $(seq 1 30); do
  if docker exec "$db" pg_isready -U postgres >/dev/null; then break; fi
  sleep 1
done
sql -c 'create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);'
for migration in supabase/migrations/*.sql; do sql < "$migration"; done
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
