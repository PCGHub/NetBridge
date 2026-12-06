#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

# Isolated development-mode SFU. No hosted account or credentials.
image=livekit/livekit-server:v1.9.6@sha256:d913bd45455a94dd00093ad9265ab6e547ddc60ace8db5645155b9c97a2b0684
server=$(docker run --rm -d -p 127.0.0.1:7880:7880 -p 127.0.0.1:7881:7881 \
  -p 127.0.0.1:7882:7882/udp "$image" --dev --bind 0.0.0.0 --node-ip 127.0.0.1)
trap 'docker stop "$server" >/dev/null' EXIT
for attempt in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:7880/ >/dev/null 2>&1; then break; fi
  sleep 1
done
export NETBRIDGE_TEST_LIVEKIT=true
export NETBRIDGE_LIVEKIT_URL=ws://127.0.0.1:7880
export NETBRIDGE_LIVEKIT_API_KEY=devkey
export NETBRIDGE_LIVEKIT_API_SECRET=secret
# Start the same isolated SQL fixture used by the database suite.
(
  source supabase/tests/start-fixture.sh
  sql < supabase/tests/phase8b-browser.sql
  export NETBRIDGE_BROWSER_DB="$db"
  bash tests/browser/run-local.sh
)
