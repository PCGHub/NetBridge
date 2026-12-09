import 'server-only';
import { authClient } from './auth';
import { livekitControl } from './livekit-control.mjs';

export async function changeOrdinaryCalls(operation: unknown, revision: unknown) {
  const auth = await authClient(true);
  const identity = await auth?.auth.getUser();
  const user = identity?.data.user;
  if (!auth || !user?.email_confirmed_at) return { status: 401, outcome: 'UNAUTHORIZED' };
  if (user.app_metadata.role !== 'admin') return { status: 403, outcome: 'FORBIDDEN' };
  const assurance = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data?.currentLevel !== 'aal2') {
    return { status: 403, outcome: 'MFA_REQUIRED' };
  }
  if ((operation !== 'resume' && operation !== 'suspend')
    || (operation === 'resume' && (typeof revision !== 'string' || !/^[0-9]{1,19}$/.test(revision)))) {
    return { status: 400, outcome: 'INVALID_REQUEST' };
  }

  if (operation === 'resume') {
    const livekit = livekitControl();
    if (!livekit) return { status: 503, outcome: 'MEDIA_UNAVAILABLE' };
    try {
      await livekit.service.listRooms();
    } catch {
      return { status: 503, outcome: 'MEDIA_UNAVAILABLE' };
    }
  }

  const { data, error } = await auth.rpc('netbridge_manage_ordinary_calls', {
    operation, expected_revision: operation === 'resume' ? revision : null,
  });
  if (error || !data) return { status: 503, outcome: 'UNAVAILABLE' };
  const outcome = data.outcome;
  if (outcome === 'OK' || outcome === 'UNCHANGED') return { status: 200, outcome };
  if (outcome === 'STALE' || outcome === 'FINANCIAL_LOCKDOWN_REQUIRED') return { status: 409, outcome };
  return { status: 503, outcome: outcome === 'CLEANUP_UNAVAILABLE' ? outcome : 'UNAVAILABLE' };
}
