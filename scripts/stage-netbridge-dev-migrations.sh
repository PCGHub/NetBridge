#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Use a fresh CLI workdir with no previous link or cached project credentials.
stage=$(mktemp -d)
destination="$stage/supabase/migrations"
mkdir -p "$destination"
declare -A mapped_sources=()
declare -A staged_versions=()

stage_migration() {
  local version=$1 source=$2 filename=$3
  if [[ -n ${staged_versions[$version]+present} ]]; then
    printf 'Duplicate staged migration version: %s\n' "$version" >&2
    exit 1
  fi
  cp "$source" "$destination/$filename"
  staged_versions[$version]=1
}

while IFS=$'\t' read -r version migration; do
  if [[ ! $version =~ ^[0-9]{14}$ || ! $migration =~ ^[0-9]+_[a-z0-9_]+$ ]]; then
    printf 'Invalid NetBridge Dev migration mapping\n' >&2
    exit 1
  fi
  filename="$migration.sql"
  if [[ -n ${mapped_sources[$filename]+present} ]]; then
    printf 'Duplicate mapped migration source: %s\n' "$filename" >&2
    exit 1
  fi
  stage_migration "$version" "supabase/migrations/$filename" "${version}_$filename"
  mapped_sources[$filename]=1
done < supabase/hosted/netbridge-dev-migration-map.tsv

for migration in supabase/migrations/*.sql; do
  filename=${migration##*/}
  if [[ -n ${mapped_sources[$filename]+present} ]]; then
    continue
  fi
  if [[ ! $filename =~ ^([0-9]{14})_[a-z0-9_]+\.sql$ ]]; then
    printf 'Unmapped migration must have a timestamp: %s\n' "$filename" >&2
    exit 1
  fi
  stage_migration "${BASH_REMATCH[1]}" "$migration" "$filename"
done

printf '%s\n' "$stage"
