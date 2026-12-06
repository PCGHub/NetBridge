import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const container = process.env.NETBRIDGE_BROWSER_DB;
const uuidPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
export const callerId = '00000000-0000-4000-a000-000000000001';
export const recipientId = '00000000-0000-4000-a000-000000000002';
export const useCallDatabase = Boolean(container);

export async function sql(query, login = 'postgres') {
  if (!/^[a-f0-9]{64}$/.test(container ?? '')) throw new Error('Missing disposable PostgreSQL container ID');
  const { stdout } = await exec('docker', ['exec', container, 'psql', '-XqAt', '-U', login, '-v', 'ON_ERROR_STOP=1', '-c', query]);
  return stdout.trim();
}

export async function callRpc(actor, action, target, key) {
  if (![callerId,recipientId].includes(actor)) throw new Error('Invalid fixture identity');
  const scope = `set role authenticated; set request.jwt.claim.sub = '${actor}';`;
  if (action === 'state') return JSON.parse(await sql(scope + 'select public.netbridge_call_state();'));
  if (!['presence','invite','accept','cancel'].includes(action)) return 'INVALID_ACTION';
  const uuid = value => value == null ? 'null' : uuidPattern.test(value) ? `'${value}'::uuid` : null;
  const targetSql = uuid(target);
  const keySql = uuid(key);
  if (!targetSql || !keySql) return 'INVALID_ACTION';
  return sql(scope + `select public.netbridge_call_action('${action}', ${targetSql}, ${keySql});`);
}
