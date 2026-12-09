#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

# Keep fixture sessions isolated from any authenticated or externally accessible preview.
if ! node -e '
const net = require("node:net");
for (const port of [3401, 3900]) {
  const server = net.createServer();
  server.once("error", () => { process.exitCode = 1; });
  server.listen(port, "127.0.0.1", () => server.close());
}
'; then
  echo 'The browser fixture requires free loopback ports 3401 and 3900.' >&2
  exit 1
fi

node tests/browser/auth-fixture.mjs &
fixture=$!
app=
trap 'kill "$fixture" ${app:+"$app"} 2>/dev/null || true' EXIT
(
  cd apps/web
  export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3900
  export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_testing_only
  export NETBRIDGE_APP_ORIGIN=http://127.0.0.1:3401
  export NETBRIDGE_SIMULATION_ONLY=true NETBRIDGE_ENABLE_SPONSORSHIP_WRITES=true
  exec node ../../node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3401
) &
app=$!
for attempt in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3401/ >/dev/null 2>&1; then break; fi
  sleep 1
done
if [[ ${NETBRIDGE_PERF_ONLY:-false} != true ]]; then
  node tests/browser/password-recovery.mjs
  node tests/browser/smoke.mjs
fi

if [[ ${NETBRIDGE_TEST_LIVEKIT:-false} == true ]]; then
  node tests/browser/livekit.mjs
  if [[ ${NETBRIDGE_TEST_COMMERCIAL_LOAD:-false} == true ]]; then
    node tests/load/commercial.mjs
    node tests/load/media.mjs
  fi
fi
