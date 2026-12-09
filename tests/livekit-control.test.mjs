import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteCallRoom, reconcileCallRooms, roomName } from '../apps/web/lib/livekit-control.mjs';

const ended = '00000000-0000-4000-a000-000000000001';
const active = '00000000-0000-4000-a000-000000000002';

test('room reconciliation is scoped, reports provider failures and retries next sweep', async () => {
  const attempts = [];
  const service = {
    listRooms: async () => [roomName(ended), roomName(active), 'other-product', 'netbridge-invalid']
      .map(name => ({ name })),
    listParticipants: async () => [{identity:'participant'}],
    removeParticipant: async (name, identity, options) => {
      assert.equal(name, roomName(ended));
      assert.equal(identity, 'participant');
      assert.ok(options.revokeTokenTs > 0n);
      throw new Error('revocation unavailable');
    },
    deleteRoom: async name => {
      attempts.push(name);
      throw { code: attempts.length === 1 ? 'unavailable' : 'not_found' };
    },
  };
  const terminalCalls = async ids => {
    assert.deepEqual(ids, [ended, active]);
    return [ended, '00000000-0000-4000-a000-000000000003'];
  };
  assert.equal(await reconcileCallRooms(service, terminalCalls), 1);
  assert.equal(await reconcileCallRooms(service, terminalCalls), 0);
  assert.deepEqual(attempts, [roomName(ended), roomName(ended)]);
  assert.equal(await deleteCallRoom(service, 'other-product'), false);
  assert.equal(attempts.length, 2);
  await assert.rejects(reconcileCallRooms(service, async () => { throw new Error('database unavailable'); }));
  assert.equal(attempts.length, 2);
});
