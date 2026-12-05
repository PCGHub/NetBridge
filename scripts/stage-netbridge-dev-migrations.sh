#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Use a fresh CLI workdir with no previous link or cached project credentials.
stage=$(mktemp -d)
mkdir -p "$stage/supabase/migrations"
while IFS=$'\t' read -r version migration; do
  migration_source="supabase/migrations/$migration.sql"
  cp "$migration_source" "$stage/supabase/migrations/${version}_${migration}.sql"
done < supabase/hosted/netbridge-dev-migration-map.tsv

for migration in supabase/migrations/*.sql; do
  filename=${migration##*/}
  if [[ $filename =~ ^[0-9]{14}_ ]]; then
    cp "$migration" "$stage/supabase/migrations/$filename"
  fi
done
printf '%s\n' "$stage"
