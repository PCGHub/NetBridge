import 'server-only';
import { cookies } from 'next/headers';
import { authClient } from './auth';
import { authConfig } from './auth-config';

const recoveryCookie = 'netbridge-recovery';

export function recoveryErrorStatus(error?: { name?: string; status?: number; code?: string }) {
  if (error?.name === 'AuthRetryableFetchError' || (error?.status ?? 0) >= 500) return 'recovery-unavailable';
  if (['otp_expired','flow_state_expired','session_not_found','session_expired'].includes(error?.code ?? '')) {
    return 'recovery-expired';
  }
  return 'recovery-invalid';
}

export async function setPasswordRecovery(sessionId: string | null) {
  const jar = await cookies();
  jar.set(recoveryCookie, sessionId ?? '', {
    httpOnly: true, sameSite: 'lax', secure: authConfig()?.secure ?? true,
    path: '/', maxAge: sessionId ? 900 : 0,
  });
}

export async function recoveryContext(writable = false) {
  const auth = await authClient(writable);
  if (!auth) return { status: 'unavailable' } as const;
  const marker = (await cookies()).get(recoveryCookie)?.value;
  if (!marker) return { status: 'expired' } as const;
  const { data, error } = await auth.auth.getClaims();
  if (error) return { status: recoveryErrorStatus(error) === 'recovery-unavailable' ? 'unavailable' : 'expired' } as const;
  const claims = data?.claims;
  if (claims?.session_id !== marker || !claims.sub) return { status: 'expired' } as const;
  const identity = await auth.auth.getUser();
  const user = identity.data.user;
  if (identity.error) {
    return { status: recoveryErrorStatus(identity.error) === 'recovery-unavailable' ? 'unavailable' : 'expired' } as const;
  }
  if (!user?.email_confirmed_at || user.id !== claims.sub) return { status: 'expired' } as const;
  if (claims.aal !== 'aal1' && claims.aal !== 'aal2') return { status: 'expired' } as const;
  const verified = user.factors?.filter(factor => factor.status === 'verified') ?? [];
  return { status: 'ready', auth, user, needsMfa: verified.length > 0 && claims.aal !== 'aal2',
    factors: verified.filter(factor => factor.factor_type === 'totp') } as const;
}
