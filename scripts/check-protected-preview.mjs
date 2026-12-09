import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';

const origin = new URL(process.argv[2] ?? '');
if (origin.protocol !== 'https:' || origin.username || origin.password ||
    origin.pathname !== '/' || origin.search || origin.hash) {
  throw new Error('Provide the exact HTTPS preview origin.');
}

const bypass = process.env.NETBRIDGE_VERCEL_PREVIEW_BYPASS;
async function request(path, method = 'GET') {
  const response = await fetch(new URL(path, origin), {
    method,
    headers: bypass ? { 'x-vercel-protection-bypass': bypass } : {},
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401 && path === '/') {
    throw new Error('Preview access denied. Use an approved Vercel automation bypass binding.');
  }
  return response;
}

const homepage = await request('/');
assert.equal(homepage.status, 200);
if (!(await homepage.text()).includes('SIMULATION ONLY')) throw new Error('Simulation homepage banner missing');

const nonce = String(randomInt(1_000_000_000));
const probe = await request('/api/v1/connectivity/probe?nonce=' + nonce);
assert.equal(probe.status, 200);
assert.deepEqual(await probe.json(), { nonce, service: 'netbridge-probe' });

// Anonymous, with no body, auth session, idempotency key, or recipient data.
const reservation = await request('/api/v1/sponsorship/request', 'POST');
assert.equal(reservation.status, 503);
assert.deepEqual(await reservation.json(), { error: 'SPONSORSHIP_DISABLED', simulation: true });
console.log('NetBridge preview homepage, nonce probe and default-off reservation verified.');
