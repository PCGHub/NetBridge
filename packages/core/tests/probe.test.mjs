import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeProbes } from '../dist/index.js';

test('successful same-origin probes report median HTTP latency', () => {
  const result = summarizeProbes([{ ok: true, ms: 40 }, { ok: true, ms: 80 }], 'wifi');
  assert.equal(result.latency, 60);
  assert.equal(result.reachable, true);
  assert.equal(result.mode, 'wifi-first');
});

test('invalid and failed samples do not verify reachability', () => {
  for (const samples of [[], [{ ok: true, ms: 50 }, { ok: false, ms: 4000 }], [{ ok: true, ms: NaN }]]) {
    const result = summarizeProbes(samples, 'cellular');
    assert.equal(result.reachable, false);
    assert.equal(result.mode, 'offline-recovery');
  }
});

test('HTTP request failures are separate from the shared packet-loss classifier', () => {
  const result = summarizeProbes([{ ok: false, ms: 4000 }, { ok: true, ms: 100 }], 'cellular');
  assert.equal(result.quality, 'excellent');
  assert.equal(result.requestFailureRatio, 0.5);
});
