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

export async function requestAudioRoom(callId: string) {
  const endpoint = process.env.NETBRIDGE_LIVEKIT_URL;
  const key = process.env.NETBRIDGE_LIVEKIT_API_KEY;
  const secret = process.env.NETBRIDGE_LIVEKIT_API_SECRET;
  if (!endpoint || !key || !secret || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(callId)) return null;
  const url = new URL(endpoint);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
    (url.protocol !== 'wss:' && !(url.protocol === 'ws:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) return null;

  const auth = await authClient(true);
  const identity = await auth?.auth.getUser();
  if (!auth || !identity?.data.user?.email_confirmed_at) return null;
  const { data, error } = await auth.rpc('netbridge_call_state');
  const accepted = !error && data?.calls?.some((call: { id: string; state: string }) => call.id === callId && call.state === 'accepted');
  if (!accepted) return null;

  const { AccessToken, TrackSource } = await import('livekit-server-sdk');
  const token = new AccessToken(key, secret, { identity: identity.data.user.id, ttl: '60s' });
  token.addGrant({
    roomJoin: true, room: 'netbridge-' + callId, canSubscribe: true,
    canPublish: true, canPublishSources: [TrackSource.MICROPHONE], canPublishData: false,
  });
  return { endpoint: url.origin, token: await token.toJwt() };
}
