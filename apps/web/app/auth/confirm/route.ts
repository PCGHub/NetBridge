import { NextResponse } from 'next/server';
import { authClient } from '../../../lib/auth';
import { authConfig } from '../../../lib/auth-config';
import { recoveryErrorStatus, setPasswordRecovery } from '../../../lib/password-recovery';

export async function GET(request: Request) {
  const config = authConfig();
  if (!config) return new NextResponse('Account service unavailable', { status: 503 });
  const query = new URL(request.url).searchParams;
  const token_hash = query.get('token_hash');
  const type = query.get('type');
  const code = query.get('code');
  const auth = await authClient(true);
  let destination = type === 'recovery'
    ? '/account?status=' + recoveryErrorStatus({ code: query.get('error_code') ?? undefined })
    : '/account?status=failed';
  if (type === 'recovery') await setPasswordRecovery(null);

  async function recoveryDestination(accessToken: string, userId: string) {
    if (!auth) return;
    const { data, error } = await auth.auth.getClaims(accessToken);
    const claims = data?.claims;
    if (error) destination = '/account?status=' + recoveryErrorStatus(error);
    if (!error && claims?.sub === userId && typeof claims.session_id === 'string' && claims.session_id) {
      await setPasswordRecovery(claims.session_id);
      destination = '/account/recover';
    }
  }

  if (auth && code && code.length <= 2048 && !token_hash && !query.has('error')) {
    const { data, error } = await auth.auth.exchangeCodeForSession(code);
    if (error && type === 'recovery') destination = '/account?status=' + recoveryErrorStatus(error);
    if (!error && data.session && data.user?.email_confirmed_at) {
      if ('redirectType' in data && data.redirectType === 'recovery') await recoveryDestination(data.session.access_token, data.user.id);
      else if (type !== 'recovery') destination = '/dashboard';
    }
  } else if (auth && token_hash && token_hash.length <= 512 && (type === 'email' || type === 'recovery')) {
    const { data, error } = await auth.auth.verifyOtp({ token_hash, type });
    if (error && type === 'recovery') destination = '/account?status=' + recoveryErrorStatus(error);
    if (!error && type === 'email') destination = '/dashboard';
    else if (!error && data.session && data.user?.email_confirmed_at) {
      await recoveryDestination(data.session.access_token, data.user.id);
    }
  }
  return NextResponse.redirect(config.appOrigin + destination, {
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
