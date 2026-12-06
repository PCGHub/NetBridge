import { NextResponse } from 'next/server';
import { authClient } from '../../../../lib/auth';

export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store' };
  const auth = await authClient();
  if (!auth) return NextResponse.json({ error: 'AUTH_UNAVAILABLE' }, { status: 503, headers });
  const { data: { user } } = await auth.auth.getUser();
  if (!user?.email_confirmed_at) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers });
  return NextResponse.json({ email: user.email, emailVerified: true }, { headers });
}
