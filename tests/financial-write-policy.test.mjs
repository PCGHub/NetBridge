import test from 'node:test';
import assert from 'node:assert/strict';
import { financialWritesBlocked } from '../apps/web/lib/financial-write-policy.ts';

test('Vercel deployment markers block financial writes even with opt-in flags', () => {
  const flags = {
    NETBRIDGE_SIMULATION_ONLY: 'true',
    NETBRIDGE_ENABLE_SPONSORSHIP_WRITES: 'true',
    NETBRIDGE_ENABLE_VTPASS_SANDBOX_WRITES: 'true',
  };
  assert.equal(financialWritesBlocked({ ...flags, VERCEL: '1' }), true);
  assert.equal(financialWritesBlocked({ ...flags, VERCEL_ENV: 'preview' }), true);
  assert.equal(financialWritesBlocked({ ...flags, VERCEL_ENV: 'production' }), true);
  assert.equal(financialWritesBlocked(flags), false);
});
