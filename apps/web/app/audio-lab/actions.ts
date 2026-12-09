'use server';

import { livekitControl, roomName } from '../../lib/livekit-control.mjs';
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

async function audioIdentity(callId: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(callId)) return { status: 'ended' } as const;
  const auth = await authClient(true);
  if (!auth) return { status: 'ended' } as const;
  const identity = await auth.auth.getUser();
  const user = identity.data.user;
  if (identity.error && identity.error.name === 'AuthRetryableFetchError') return { status: 'unavailable' } as const;
  if (!user?.email_confirmed_at) return { status: 'ended' } as const;
  return { status: 'accepted', auth, identity: user.id } as const;
}

async function audioState(auth: NonNullable<Awaited<ReturnType<typeof authClient>>>, callId: string) {
  const { data, error } = await auth.rpc('netbridge_call_state');
  if (error) return { status: 'unavailable' } as const;
  const call = data?.calls?.find((item: { id: string }) => item.id === callId);
  const expiresAt = Date.parse(call?.expires_at ?? '');
  if (call?.state !== 'accepted' || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return { status: 'ended' } as const;
  }
  return { status: 'accepted', expiresAt } as const;
}

export async function checkAudioRoom(callId: string) {
  const identity = await audioIdentity(callId);
  return identity.status === 'accepted' ? audioState(identity.auth, callId) : identity;
}

export async function requestAudioRoom(callId: string) {
  const livekit = livekitControl();
  if (!livekit) return { status: 'unavailable' } as const;
  let last = performance.now();
  function elapsed() {
    const current = performance.now();
    const duration = Math.round(current - last);
    last = current;
    return duration;
  }
  const identity = await audioIdentity(callId);
  if (identity.status !== 'accepted') return identity;
  const authenticationMs = elapsed();
  // The transactional claim verifies the participant and accepted call before any SFU operation.
  const claim = await identity.auth.rpc('netbridge_claim_media_room', { call_id: callId });
  const claimMs = elapsed();
  if (!claim || claim.error) return { status: 'unavailable' } as const;
  if (claim.data === 'DENIED') return { status: 'ended' } as const;
  const room = roomName(callId.toLowerCase());
  try {
    if (claim.data === 'CREATE') {
      await livekit.service.createRoom({ name: room, emptyTimeout: 1800, departureTimeout: 1800, maxParticipants: 2 });
    } else if (claim.data === 'EXISTING') {
      // Another participant may be provisioning. A missing room is never recreated.
      let found = false;
      for (const delay of [0, 150, 300, 600]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        if ((await livekit.service.listRooms([room])).length) { found = true; break; }
      }
      if (!found) return { status: 'unavailable' } as const;
    } else return { status: 'unavailable' } as const;
  } catch {
    return { status: 'unavailable' } as const;
  }
  // A terminal transition can race room creation. Recheck before signing.
  const roomMs = elapsed();
  const admission = await audioState(identity.auth, callId);
  if (admission.status !== 'accepted') {
    return admission;
  }

  const revalidationMs = elapsed();
  const { AccessToken, TrackSource } = await import('livekit-server-sdk');
  const ttl = Math.min(60, Math.floor((admission.expiresAt - Date.now()) / 1000));
  if (ttl < 1) return { status: 'ended' } as const;
  const token = new AccessToken(livekit.key, livekit.secret, { identity: identity.identity, ttl });
  token.addGrant({
    roomJoin: true, room, canSubscribe: true,
    canPublish: true, canPublishSources: [TrackSource.MICROPHONE], canPublishData: false,
  });
  const signed = await token.toJwt();
  return { status: 'accepted', expiresAt: admission.expiresAt, endpoint: livekit.endpoint, token: signed,
    timings: { authenticationMs, claimMs, roomMs, revalidationMs, signingMs: elapsed() } } as const;
}
