#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

image=${NETBRIDGE_CLEANUP_IMAGE:-netbridge-cleanup:local}
if [[ ${NETBRIDGE_SKIP_CLEANUP_BUILD:-false} != true ]]; then
  docker build -f Dockerfile.cleanup -t "$image" .
fi

docker run --rm --network none --entrypoint sh "$image" -ec '
  test "$(id -u)" -ne 0
  node --version | grep -q "^v24\."
  psql --version
  test ! -d /app/node_modules/next
'
if docker image inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$image" |
  grep -E '^(NETBRIDGE_LIVEKIT_API_(KEY|SECRET)|PGPASSWORD|PGPASSFILE)=' >/dev/null; then
  echo 'Runtime credential settings found in image metadata' >&2
  exit 1
fi
if disabled=$(docker run --rm --network none "$image" --once 2>&1); then
  echo 'The unconfigured image started unexpectedly' >&2
  exit 1
fi
printf '%s\n' "$disabled" | grep -q 'Call cleanup is disabled'

NETBRIDGE_FIXTURE_LISTEN=127.0.0.1
source supabase/tests/start-fixture.sh
provider=
worker=
cleanup() {
  if [[ -n $worker ]]; then docker rm -f "$worker" >/dev/null 2>&1 || true; fi
  if [[ -n $provider ]]; then
    docker kill --signal CONT "$provider" >/dev/null 2>&1 || true
    docker stop "$provider" >/dev/null
  fi
  docker stop "$db" >/dev/null
}
trap cleanup EXIT
sql < supabase/tests/phase8b-browser.sql
sql <<'SQL'
insert into netbridge.call_activations (id, caller_id, recipient_id, request_key, cancelled_at)
values ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-a000-000000000001',
        '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000012', now());
SQL

# All containers share the database's network-less namespace. No host port is exposed.
provider=$(docker run --rm -d --network "container:$db" \
  livekit/livekit-server:v1.9.6@sha256:d913bd45455a94dd00093ad9265ab6e547ddc60ace8db5645155b9c97a2b0684 \
  --dev --bind 127.0.0.1 --node-ip 127.0.0.1)
fixture=(--network "container:$db" --read-only --cap-drop ALL --security-opt no-new-privileges
  -e PGHOST=127.0.0.1 -e PGDATABASE=postgres -e PGUSER=call_cleanup_fixture -e PGSSLMODE=disable
  -e NETBRIDGE_LIVEKIT_MANAGED_ROOMS=true -e NETBRIDGE_CALL_CLEANUP_ENABLED=true
  -e NETBRIDGE_LIVEKIT_URL=ws://127.0.0.1:7880 -e NETBRIDGE_LIVEKIT_API_KEY=devkey -e NETBRIDGE_LIVEKIT_API_SECRET=secret)
room=netbridge-00000000-0000-4000-a000-000000000011
provider_action() {
  docker run --rm "${fixture[@]}" --entrypoint node "$image" --input-type=module -e '
    import { livekitControl } from "./apps/web/lib/livekit-control.mjs";
    const { service } = livekitControl();
    const [action, name] = process.argv.slice(1);
    if (action === "create") await service.createRoom({name});
    else if ((await service.listRooms([name])).length) process.exitCode = 1;
  ' "$1" "$room"
}
until_success() {
  for attempt in $(seq 1 60); do
    if "$@"; then return 0; fi
    sleep 0.25
  done
  echo "Timed out waiting for $1" >&2
  return 1
}
has_log() { docker logs "$worker" 2>&1 | grep -F "$1" >/dev/null; }
lease_held() { [[ $(sql -Atc 'select holder is not null from netbridge.call_cleanup_lease') == t ]]; }
until_success provider_action create

holder=00000000-0000-4000-a000-000000000013
test "$(sql -Atc "select netbridge.claim_call_cleanup_lease('$holder')")" = t
if docker run --rm "${fixture[@]}" "$image" --once; then
  echo 'A second worker acquired the held lease' >&2
  exit 1
fi
test "$(sql -Atc 'select holder from netbridge.call_cleanup_lease')" = "$holder"
test "$(sql -Atc "select netbridge.claim_call_cleanup_lease('$holder',true)")" = t

docker kill --signal STOP "$provider" >/dev/null
worker=$(docker run -d "${fixture[@]}" "$image")
until_success has_log '"status":"degraded"'
docker kill --signal CONT "$provider" >/dev/null
until_success has_log '"roomRemoved":true'
until_success has_log '"status":"ok"'
provider_action absent

# Trigger SIGTERM during a provider timeout, with the worker lease held.
docker kill --signal STOP "$provider" >/dev/null
until_success lease_held
docker stop -t 30 "$worker" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}}' "$worker")" = 0
test "$(sql -Atc 'select holder is null from netbridge.call_cleanup_lease')" = t
echo 'Cleanup image verified startup guards, single lease, provider recovery, health events and SIGTERM lease release.'
