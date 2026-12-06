import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulatedProvider } from '../dist/index.js';

const input = {
  reference: 'delivered-order-001',
  productId: 'sim-mtn-100',
  msisdn: '+2348031234567',
};

test('catalogue and all outcomes are simulated', async () => {
  const provider = new SimulatedProvider();
  const products = await provider.catalogue();
  assert.ok(products.length > 0 && products.every(product => product.simulated));
  for (const status of ['delivered', 'failed', 'unknown']) {
    const reference = status + '-order-001000';
    const order = await provider.purchase({ ...input, reference });
    assert.equal(order.status, status);
    assert.equal(order.simulated, true);
    assert.deepEqual(await provider.query(reference), order);
  }
});

test('concurrent identical requests are idempotent and conflicting requests cannot overwrite an order', async () => {
  const provider = new SimulatedProvider();
  const [first, duplicate, conflict] = await Promise.allSettled([
    provider.purchase(input),
    provider.purchase(input),
    provider.purchase({ ...input, productId: 'sim-glo-100' }),
  ]);
  assert.equal(first.status, 'fulfilled');
  assert.deepEqual(duplicate, first);
  assert.equal(conflict.status, 'rejected');
  assert.match(conflict.reason.message, /IDEMPOTENCY_CONFLICT/);
  first.value.status = 'failed';
  assert.equal((await provider.query(input.reference)).status, 'delivered');
});

test('invalid orders do not create records', async () => {
  const provider = new SimulatedProvider();
  await assert.rejects(provider.purchase({ ...input, reference: 'short' }), /INVALID_REFERENCE/);
  await assert.rejects(provider.purchase({ ...input, msisdn: 'invalid' }), /INVALID_MSISDN/);
  await assert.rejects(provider.purchase({ ...input, productId: 'missing' }), /UNKNOWN_PRODUCT/);
  assert.equal(await provider.query(input.reference), undefined);
});
