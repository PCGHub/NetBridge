import { RoomServiceClient } from 'livekit-server-sdk';

const callIdPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const prefix = 'netbridge-';

/** @param {string} id */
export function roomName(id) {
  if (!callIdPattern.test(id)) throw new Error('Invalid call ID');
  return prefix + id;
}

export function livekitControl() {
  const { NETBRIDGE_LIVEKIT_URL: endpoint, NETBRIDGE_LIVEKIT_API_KEY: key,
    NETBRIDGE_LIVEKIT_API_SECRET: secret, NETBRIDGE_LIVEKIT_MANAGED_ROOMS: managed } = process.env;
  if (managed !== 'true' || !endpoint || !key || !secret) return null;
  const url = URL.parse(endpoint);
  if (!url || url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
    (url.protocol !== 'wss:' && !(url.protocol === 'ws:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) return null;
  const service = new RoomServiceClient(url.origin.replace(/^ws/, 'http'), key, secret,
    { requestTimeout: 3, failover: false });
  return { endpoint: url.origin, key, secret, service };
}

/** @param {Pick<RoomServiceClient, 'deleteRoom'|'listParticipants'|'removeParticipant'>} service @param {string} id */
export async function deleteCallRoom(service, id) {
  let room;
  try { room = roomName(id); } catch { return false; }

  let revocationFailures = 0;
  try {
    const participants = await service.listParticipants(room);
    const revokeTokenTs = BigInt(Math.floor(Date.now() / 1000) + 1);
    const outcomes = await Promise.allSettled(participants.map(participant =>
      service.removeParticipant(room, participant.identity, { revokeTokenTs })));
    revocationFailures = outcomes.filter(result => result.status === 'rejected').length;
  } catch (error) {
    if (error?.code === 'not_found') return true;
    revocationFailures = 1;
  }

  let removed;
  try {
    await service.deleteRoom(room);
    removed = true;
  } catch (error) {
    removed = error?.code === 'not_found';
  }
  // Cloud revocation support is a provider property. Record requests, not claims
  // that a token was invalidated. A closed room stays protected independently.
  console.info(JSON.stringify({ event: 'call_media_cleanup', callId: id, roomRemoved: removed, revocationFailures }));
  return removed;
}

/** @param {Pick<RoomServiceClient, 'listRooms'|'deleteRoom'|'listParticipants'|'removeParticipant'>} service
 * @param {(ids: string[]) => Promise<string[]>} terminalCalls */
export async function reconcileCallRooms(service, terminalCalls) {
  const rooms = await service.listRooms();
  const ids = rooms.map(room => room.name).filter(name => name.startsWith(prefix))
    .map(name => name.slice(prefix.length)).filter(id => callIdPattern.test(id));
  let pending = 0;
  for (let offset = 0; offset < ids.length; offset += 20) {
    const batch = ids.slice(offset, offset + 20);
    const terminal = new Set(await terminalCalls(batch));
    const results = await Promise.all(batch.filter(id => terminal.has(id))
      .map(id => deleteCallRoom(service, id)));
    pending += results.filter(result => !result).length;
  }
  return pending;
}
