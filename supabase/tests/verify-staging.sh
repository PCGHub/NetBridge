#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

stage=$(bash scripts/stage-netbridge-dev-migrations.sh)
trap 'rm -rf "$stage"' EXIT
while IFS=$'\t' read -r version migration; do
  cmp "supabase/migrations/$migration.sql" "$stage/supabase/migrations/${version}_${migration}.sql"
  test ! -e "$stage/supabase/migrations/$migration.sql"
done < supabase/hosted/netbridge-dev-migration-map.tsv

source_files=(supabase/migrations/*.sql)
staged_files=("$stage"/supabase/migrations/*.sql)
test "${#staged_files[@]}" -eq "${#source_files[@]}"
echo 'Hosted staging preserves migration SQL and includes each source once.'
