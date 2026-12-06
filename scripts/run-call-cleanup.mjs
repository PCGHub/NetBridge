import { execFile } from 'node:child_process';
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

do {
  try {
    const pending = await reconcileCallRooms(livekit.service, async ids => {
      // Reconciliation supplies only validated canonical UUIDs from managed room names.
      const { stdout } = await exec('psql', ['-XqwAt', '-v', 'ON_ERROR_STOP=1', '-c',
        `select netbridge.terminal_call_rooms('{${ids.join(',')}}'::uuid[]);`],
        { timeout: 4000, env: { ...process.env, PGCONNECT_TIMEOUT: '3' } });
      return stdout.trim().split('\n');
    });
    if (pending) throw new Error('Rooms pending');
  } catch {
    console.error('Call cleanup could not confirm removal. A later sweep must retry.');
    if (once) process.exitCode = 1;
  }
  if (!once) await setTimeout(2000);
} while (!once);
