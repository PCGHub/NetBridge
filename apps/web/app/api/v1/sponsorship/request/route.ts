import { NextResponse } from 'next/server';
import { authClient } from '../../../../../lib/auth';
import { authConfig } from '../../../../../lib/auth-config';
import { financialWritesBlocked } from '../../../../../lib/financial-write-policy';

const statuses = {
  ACCEPTED: 202,
  INVALID_REQUEST: 400,
  UNAUTHORIZED: 401,
  SIMULATION_DENIED: 403,
  SIMULATION_LIMIT: 409,
  SIMULATION_COOLDOWN: 409,
  IDEMPOTENCY_CONFLICT: 409,
  RATE_LIMIT: 429,
  SPONSORSHIP_DISABLED: 503,
} as const;

function failure(error: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error, simulation: true }, {
    status, headers: { 'Cache-Control': 'private, no-store', ...headers },
  });
}

async function productFrom(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(256);
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        void reader.cancel().catch(() => {});
        return null;
      }
      bytes.set(value, length);
      length += value.length;
    }
    const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)));
    if (typeof body === 'object' && body !== null && Object.keys(body).length === 1 && 'productId' in body
      && (body.productId === 'sim-mtn-100' || body.productId === 'sim-glo-100')) return body.productId;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
  return null;
}

export async function POST(request: Request) {
  const config = authConfig();
  if (financialWritesBlocked() || process.env.NETBRIDGE_SIMULATION_ONLY !== 'true'
    || process.env.NETBRIDGE_ENABLE_SPONSORSHIP_WRITES !== 'true' || !config) {
    return failure('SPONSORSHIP_DISABLED', 503);
  }
  if (request.headers.get('origin') !== config.appOrigin) return failure('ORIGIN_DENIED', 403);

  const auth = await authClient(true);
  const identity = await auth?.auth.getUser();
  if (!auth || !identity?.data.user?.email_confirmed_at) return failure('UNAUTHORIZED', 401);

  const key = request.headers.get('idempotency-key');
  const product = await productFrom(request);
  // Pass invalid inputs as null so authenticated attempts still consume the SQL rate limit.
  const { data, error } = await auth.rpc('netbridge_request_simulation', {
    idempotency_key: key && /^[A-Za-z0-9_-]{16,128}$/.test(key) ? key : null,
    product_id: product,
  });
  if (error || !data || typeof data.code !== 'string' || !Object.hasOwn(statuses, data.code)) {
    return failure('SPONSORSHIP_UNAVAILABLE', 503);
  }
  const code = data.code as keyof typeof statuses;
  if (code !== 'ACCEPTED') {
    const retryAfter = Number.isInteger(data.retryAfter) && data.retryAfter > 0 && data.retryAfter <= 60
      ? data.retryAfter : 60;
    return failure(code, statuses[code], code === 'RATE_LIMIT' ? { 'Retry-After': String(retryAfter) } : undefined);
  }
  return NextResponse.json({
    simulation: true,
    id: data.id,
    productId: data.productId,
    state: data.state,
    amountKobo: data.amountKobo,
  }, { status: 202, headers: { 'Cache-Control': 'private, no-store' } });
}
