'use server';

import { livekitControl, deleteCallRoom } from '../../lib/livekit-control.mjs';
import { authClient } from '../../lib/auth';

export async function callAction(action: string, target?: string, requestKey?: string) {
  const auth = await authClient(true);
  const identity = await auth?.auth.getUser();
  if (!auth || !identity?.data.user?.email_confirmed_at) return { status: 'UNAUTHORIZED', data: null };
  const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
  if (!['presence', 'invite', 'accept', 'cancel'].includes(action) ||
    (target && !uuid.test(target)) || (requestKey && !uuid.test(requestKey))) {
    return { status: 'INVALID_ACTION', data: null };
  }
  const change = await auth.rpc('netbridge_call_action', {
    action, target: target || null, request_key: requestKey || null,
  });
  if (action === 'cancel' && target && change.data === 'OK' && !change.error) {
    const livekit = livekitControl();
    if (livekit && !await deleteCallRoom(livekit.service, target.toLowerCase())) {
      console.warn('Call cancelled; media removal awaits reconciliation.');
    }
  }
  const { data, error } = await auth.rpc('netbridge_call_state');
  return { status: change.error || error ? 'UNAVAILABLE' : String(change.data), data: error ? null : data };
}
