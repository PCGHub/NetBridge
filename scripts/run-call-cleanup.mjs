import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { setTimeout } from 'node:timers/promises';
import { livekitControl, reconcileCallRooms } from '../apps/web/lib/livekit-control.mjs';

const exec = promisify(execFile);
const livekit = livekitControl();
const once = process.argv[2] === '--once';
if (!livekit || process.env.NETBRIDGE_CALL_CLEANUP_ENABLED !== 'true' ||
    !process.env.PGHOST || !process.env.PGDATABASE || !process.env.PGUSER) {
  console.error('Call cleanup is disabled or its dedicated connections are missing.');
  process.exit(1);
}

async function query(statement) {
  const { stdout } = await exec('psql', ['-XqwAt', '-v', 'ON_ERROR_STOP=1', '-c', statement],
    { timeout: 4000, env: { ...process.env, PGCONNECT_TIMEOUT: '3' } });
  return stdout.trim();
}

const worker = randomUUID();
const lease = async (release = false) =>
  await query(`select netbridge.claim_call_cleanup_lease('${worker}', ${release});`) === 't';
const reportHealth = async healthy =>
  await query(`select netbridge.report_call_cleanup_health('${worker}', ${healthy});`) === 't';
const stopping = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stopping.abort());
let failures = 0;
let lastHealthy = 0;

do {
  let acquired = false;
  try {
    acquired = await lease();
    if (!acquired && once) throw new Error('Cleanup lease held');
    if (acquired) {
      const pending = await reconcileCallRooms(livekit.service, async ids => {
        if (stopping.signal.aborted || !await lease()) throw new Error('Cleanup interrupted');
        // Reconciliation supplies only validated canonical UUIDs.
        const result = await query(`select netbridge.terminal_call_rooms('${worker}', '{${ids.join(',')}}'::uuid[]);`);
        return result ? result.split('\n') : [];
      });
      if (pending || stopping.signal.aborted || (!once && !await reportHealth(true))) throw new Error('Cleanup not ready');
      if (failures || Date.now() - lastHealthy >= 30000) {
        console.info(JSON.stringify({ event: 'call_cleanup_health', status: 'ok' }));
        lastHealthy = Date.now();
      }
    }
    failures = 0;
  } catch {
    if (acquired) await reportHealth(false).catch(() => {});
    if (!stopping.signal.aborted) {
      failures++;
      console.error(JSON.stringify({ event: 'call_cleanup_health', status: 'degraded', failures }));
      if (once) process.exitCode = 1;
    }
  } finally {
    if (acquired) {
      if (stopping.signal.aborted) await reportHealth(false).catch(() => {});
      try { await lease(true); } catch { /* The lease expires after an unclean shutdown. */ }
    }
  }
  if (!once && !stopping.signal.aborted) {
    const delay = Math.min(30000, 2000 * 2 ** Math.min(failures, 4));
    await setTimeout(delay, undefined, { signal: stopping.signal }).catch(() => {});
  }
} while (!once && !stopping.signal.aborted);
