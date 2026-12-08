#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

# Isolated development-mode SFU. No hosted account or credentials.
image=livekit/livekit-server:v1.9.6@sha256:d913bd45455a94dd00093ad9265ab6e547ddc60ace8db5645155b9c97a2b0684
config=$(mktemp)
printf 'room:\n  auto_create: false\n' > "$config"
relay_dir=$(mktemp -d)
relay=
server=
cleanup() {
  if [[ -n $relay ]]; then kill "$relay" 2>/dev/null || true; wait "$relay" 2>/dev/null || true; fi
  if [[ -n $server ]]; then docker stop "$server" >/dev/null; fi
  rm -rf "$relay_dir"
  rm -f "$config"
}
trap cleanup EXIT
udp_port=7882
tcp_port=7881
if [[ ${NETBRIDGE_TEST_UDP_RELAY:-false} == true ]]; then
  udp_port=17882
  tcp_port=17881
  export NETBRIDGE_UDP_CONTROL="$relay_dir/control.json" NETBRIDGE_UDP_STATS="$relay_dir/stats.json"
  node tests/browser/udp-relay.mjs "$NETBRIDGE_UDP_CONTROL" "$NETBRIDGE_UDP_STATS" 7882 17882 7881 17881 &
  relay=$!
fi
server=$(docker run -v "$config:/netbridge-livekit.yaml:ro" --rm -d -p 127.0.0.1:7880:7880 -p "127.0.0.1:$tcp_port:7881" \
  -p "127.0.0.1:$udp_port:7882/udp" "$image" --dev --config /netbridge-livekit.yaml --bind 0.0.0.0 --node-ip 127.0.0.1)
for attempt in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:7880/ >/dev/null 2>&1; then break; fi
  sleep 1
done
export NETBRIDGE_TEST_LIVEKIT=true
export NETBRIDGE_TEST_SFU_ID="$server"
export NETBRIDGE_LIVEKIT_MANAGED_ROOMS=true
export NETBRIDGE_LIVEKIT_URL=ws://127.0.0.1:7880
export NETBRIDGE_LIVEKIT_API_KEY=devkey
export NETBRIDGE_LIVEKIT_API_SECRET=secret
# Start the same isolated SQL fixture used by the database suite.
(
  source supabase/tests/start-fixture.sh
  sql < supabase/tests/phase8b-browser.sql
  export NETBRIDGE_BROWSER_DB="$db"
  worker_tools=$(mktemp -d)
  cat > "$worker_tools/psql" <<'SH'
#!/usr/bin/env bash
exec docker exec "$NETBRIDGE_BROWSER_DB" psql -d postgres -U call_cleanup_fixture "$@"
SH
  chmod +x "$worker_tools/psql"
  PATH="$worker_tools:$PATH" PGHOST=fixture PGDATABASE=postgres PGUSER=call_cleanup_fixture \
    NETBRIDGE_CALL_CLEANUP_ENABLED=true node scripts/run-call-cleanup.mjs &
  worker=$!
  trap 'kill "$worker" 2>/dev/null || true; rm -rf "$worker_tools"; docker stop "$db" >/dev/null' EXIT
  bash tests/browser/run-local.sh
)
