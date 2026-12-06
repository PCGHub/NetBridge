import { NextResponse } from 'next/server';
import { authClient } from '../../../lib/auth';
import { authConfig } from '../../../lib/auth-config';

export async function GET(request: Request) {
  const config = authConfig();
  if (!config) return new NextResponse('Account service unavailable', { status: 503 });
  const query = new URL(request.url).searchParams;
  const token_hash = query.get('token_hash');
  const type = query.get('type');
  const auth = await authClient(true);
  let destination = '/account?status=failed';
  if (auth && token_hash && token_hash.length <= 512 && (type === 'email' || type === 'recovery')) {
    const { error } = await auth.auth.verifyOtp({ token_hash, type });
    if (!error) destination = type === 'recovery' ? '/account/recover' : '/dashboard';
  }
  return NextResponse.redirect(config.appOrigin + destination, {
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
