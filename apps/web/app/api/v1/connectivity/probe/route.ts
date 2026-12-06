import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const nonce = new URL(request.url).searchParams.get('nonce');
  const headers = { 'Cache-Control': 'no-store, max-age=0' };
  if (!nonce || !/^\d{1,20}$/.test(nonce)) return new NextResponse(null, { status: 400, headers });
  return NextResponse.json({ nonce, service: 'netbridge-probe' }, { headers });
}
