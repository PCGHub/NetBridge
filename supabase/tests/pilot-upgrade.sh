#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
NETBRIDGE_FIXTURE_HOSTED_BASELINE=true source supabase/tests/start-fixture.sh
private_tables="select count(*) from pg_class where relnamespace = 'netbridge'::regnamespace and relkind = 'r' and relrowsecurity"
test "$(sql -Atc "$private_tables")" = 25

# Retain a pre-upgrade offline backup and use a different database for rollback.
docker exec "$db" pg_dump -U postgres -Fc -f /tmp/pre-pilot.dump postgres
for migration in supabase/migrations/*_vtpass_isolated_recipient.sql supabase/local-migrations/*.sql; do
  sql < "$migration"
done
test "$(sql -Atc "$private_tables")" = 29
sql -c "create role call_cleanup_fixture login; grant netbridge_call_cleanup to call_cleanup_fixture with inherit true, set false;"
sql < supabase/tests/managed-call-security.sql
docker exec "$db" createdb -U postgres pilot_before
docker exec "$db" pg_restore -U postgres --exit-on-error -d pilot_before /tmp/pre-pilot.dump
test "$(sql -d pilot_before -Atc "$private_tables")" = 25
test "$(sql -d pilot_before -Atc 'select not enabled and not api_enabled from netbridge.simulation_wallet where singleton')" = t
test "$(sql -d pilot_before -Atc "select to_regclass('netbridge.call_cleanup_lease') is null")" = t
echo 'Hosted-shape baseline, four candidate migrations, managed ACLs and pre-upgrade restore passed.'
