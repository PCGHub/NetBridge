import { authConfig } from '../../../../../lib/auth-config';
import { changeOrdinaryCalls } from '../../../../../lib/ordinary-call-operations';

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const config = authConfig();
  if (!config || request.headers.get('origin') !== config.appOrigin) {
    return Response.json({ outcome: 'ORIGIN_DENIED' }, { status: 403, headers });
  }
  const operation = request.headers.get('x-netbridge-operation');
  const revision = request.headers.get('if-match');
  const { status, outcome } = await changeOrdinaryCalls(operation, revision);
  return Response.json({ outcome }, { status, headers });
}
