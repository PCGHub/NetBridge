'use server';

import { authClient } from '../../lib/auth';

export async function recordAudioLab(id: string, durationMs: number, bytes: number) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ||
    !Number.isSafeInteger(durationMs) || !Number.isSafeInteger(bytes)) return false;
  const auth = await authClient(true);
  const identity = await auth?.auth.getUser();
  if (!auth || !identity?.data.user?.email_confirmed_at) return false;
  const { data, error } = await auth.rpc('netbridge_record_audio_lab', {
    session_id: id, duration_ms: durationMs, transport_bytes: bytes,
  });
  return !error && data === true;
}

async function audioAdmission(callId: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(callId)) return { status: 'ended' } as const;
  const auth = await authClient(true);
  if (!auth) return { status: 'ended' } as const;
  const identity = await auth.auth.getUser();
  const user = identity.data.user;
  if (identity.error && identity.error.name === 'AuthRetryableFetchError') return { status: 'unavailable' } as const;
  if (!user?.email_confirmed_at) return { status: 'ended' } as const;
  const { data, error } = await auth.rpc('netbridge_call_state');
  if (error) return { status: 'unavailable' } as const;
  const call = data?.calls?.find((item: { id: string }) => item.id === callId);
  const expiresAt = Date.parse(call?.expires_at ?? '');
  if (call?.state !== 'accepted' || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return { status: 'ended' } as const;
  }
  return { status: 'accepted', expiresAt, identity: user.id } as const;
}

export async function checkAudioRoom(callId: string) {
  const admission = await audioAdmission(callId);
  return admission.status === 'accepted' ? { status: admission.status, expiresAt: admission.expiresAt } : admission;
}

export async function requestAudioRoom(callId: string) {
  const endpoint = process.env.NETBRIDGE_LIVEKIT_URL;
  const key = process.env.NETBRIDGE_LIVEKIT_API_KEY;
  const secret = process.env.NETBRIDGE_LIVEKIT_API_SECRET;
  if (!endpoint || !key || !secret) return { status: 'unavailable' } as const;
  const url = new URL(endpoint);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
    (url.protocol !== 'wss:' && !(url.protocol === 'ws:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) return { status: 'unavailable' } as const;

  const admission = await audioAdmission(callId);
  if (admission.status !== 'accepted') return admission;

  const { AccessToken, TrackSource } = await import('livekit-server-sdk');
  const ttl = Math.min(60, Math.floor((admission.expiresAt - Date.now()) / 1000));
  if (ttl < 1) return { status: 'ended' } as const;
  const token = new AccessToken(key, secret, { identity: admission.identity, ttl });
  token.addGrant({
    roomJoin: true, room: 'netbridge-' + callId, canSubscribe: true,
    canPublish: true, canPublishSources: [TrackSource.MICROPHONE], canPublishData: false,
  });
  return { status: 'accepted', expiresAt: admission.expiresAt, endpoint: url.origin, token: await token.toJwt() } as const;
}
