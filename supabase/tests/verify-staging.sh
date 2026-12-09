#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

sha256sum -c supabase/review/managed-call-rooms.sha256
sha256sum -c supabase/review/ordinary-call-operations.sha256

fixture=$(mktemp)
stage=
trap 'rm -f "$fixture"; if [[ -n $stage ]]; then rm -rf "$stage"; fi' EXIT
if bash scripts/stage-netbridge-dev-migrations.sh >/dev/null 2>&1; then
  echo 'Staging allowed unverified communication history' >&2
  exit 1
fi
# Synthetic timestamps for local tests only. Never use them for a linked push.
printf '%s\t%s\n' 20261205230801 20261205170000_call_activation \
  20261205230802 20261205170100_communication_operations > "$fixture"
stage=$(bash scripts/stage-netbridge-dev-migrations.sh "$fixture")
while IFS=$'\t' read -r version migration; do
  cmp "supabase/migrations/$migration.sql" "$stage/supabase/migrations/${version}_${migration}.sql"
  test ! -e "$stage/supabase/migrations/$migration.sql"
done < <(cat supabase/hosted/netbridge-dev-migration-map.tsv "$fixture")

source_files=(supabase/migrations/*.sql)
staged_files=("$stage"/supabase/migrations/*.sql)
test "${#staged_files[@]}" -eq "${#source_files[@]}"
echo 'Hosted staging preserves migration SQL and includes each source once.'
