import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, defaultTiers, populations, project } from '../apps/web/app/admin/commercial/model.ts';

test('bundle rounding, expiration and infrastructure feed one financial projection', () => {
  const sample = project(1000,defaults,25000);
  assert.deepEqual([sample.active,sample.paying,sample.peak,sample.windows,sample.providerTransactions],[300,100,15,5,500]);
  assert.equal(sample.revenue,100000);
  assert.equal(sample.providerCharges,1000);
  assert.equal(sample.expenditure,67800);
  assert.equal(sample.contribution,32200);
  const monthly = project(1000,{...defaults,expiryDays:30},25000);
  assert.equal(monthly.providerTransactions,200);
  assert.ok(monthly.expenditure<sample.expenditure);
  assert.ok(monthly.allowanceMinutes>sample.allowanceMinutes);
  assert.equal(project(1000,{...defaults,conversion:0},25000).breakEven,null);
  assert.equal(project(1000,{...defaults,fee:100},25000).breakEven,null);
  assert.equal(project(1000,{...defaults,minutes:0},25000).providerTransactions,0);
});

test('all six scenarios use separate workload and infrastructure inputs', () => {
  const rows=populations.map((n,i)=>project(n,defaults,defaultTiers[i]));
  assert.deepEqual(rows.map(r=>r.peak),[2,15,150,1500,7500,15000]);
  assert.deepEqual(rows.map(r=>r.infrastructure),defaultTiers);
  assert.equal(rows.at(-1).apiDaily,6000000);
  assert.equal(rows.at(-1).providerTransactions,500000);
});
