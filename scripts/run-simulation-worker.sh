#!/usr/bin/env bash
set -euo pipefail

: "${PGHOST:?Set PGHOST for the independent NetBridge database}"
: "${PGDATABASE:?Set PGDATABASE for the independent NetBridge database}"
: "${PGUSER:?Set PGUSER to the dedicated worker login}"
if [[ ${NETBRIDGE_SIMULATION_WORKER_ENABLED:-false} != true ]]; then
  echo 'NetBridge simulation worker is disabled.' >&2
  exit 1
fi

case ${1:-} in
  --once|'') ;;
  *) echo 'Usage: run-simulation-worker.sh [--once]' >&2; exit 2 ;;
esac

while true; do
  psql -X -w -At -v ON_ERROR_STOP=1 -c 'select netbridge.expire_call_activations()' >/dev/null
  processed=$(psql -X -w -At -v ON_ERROR_STOP=1 -c 'select (netbridge.process_simulation()).id')
  if [[ ${1:-} == --once ]]; then break; fi
  if [[ -z $processed ]]; then sleep 2; fi
done
