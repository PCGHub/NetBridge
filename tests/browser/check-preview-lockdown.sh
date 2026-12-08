#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../apps/web"

# All values are local fixtures. The application should reject before Auth or CSRF.
export VERCEL_ENV=preview
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3900
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_testing_only
export NETBRIDGE_APP_ORIGIN=http://127.0.0.1:3402
export NETBRIDGE_SIMULATION_ONLY=true NETBRIDGE_ENABLE_SPONSORSHIP_WRITES=true
export NETBRIDGE_ENABLE_VTPASS_SANDBOX_WRITES=true
node ../../node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3402 &
app=$!
trap 'kill "$app" 2>/dev/null || true; wait "$app" 2>/dev/null || true' EXIT

for attempt in $(seq 1 20); do
  kill -0 "$app"
  if curl -fsS http://127.0.0.1:3402/ >/dev/null 2>&1; then break; fi
  sleep 1
done
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
const origin = 'http://127.0.0.1:3402';
const response = await fetch(origin + '/api/v1/sponsorship/request', {
  method: 'POST',
  headers: { origin, 'content-type': 'application/json' },
  body: JSON.stringify({ productId: 'sim-mtn-100' }),
  signal: AbortSignal.timeout(10000),
});
assert.equal(response.status, 503);
assert.deepEqual(await response.json(), { error: 'SPONSORSHIP_DISABLED', simulation: true });
console.log('Vercel reservation route rejected an opt-in fixture before authentication.');
JS
