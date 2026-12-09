import test from 'node:test';
import assert from 'node:assert/strict';
import { VtpassSandbox, TEST_RECIPIENT, classify, isApprovedAirtelQuote, kobo, normalizeBundle, reference } from '../apps/web/lib/vtpass/adapter.ts';
import { submitPurchase, verifyPurchase } from '../apps/web/lib/vtpass/acceptance.ts';

const config = { baseUrl: 'https://sandbox.vtpass.com/api', apiKey: 'fixture-api', publicKey: 'fixture-public', secretKey: 'fixture-secret' };
const ref = '202612061200' + 'a'.repeat(32);
const bundle = normalizeBundle('airtel-data', { variation_code: 'fixture-airtel-25', name: '25 MB - 1 day', variation_amount: '49.99', fixedPrice: 'Yes' });
const body = (status, amount = '100.00', requestId = ref) => ({
  code: '000', requestId, content: { transactions: { status, amount } },
});

test('sandbox host is pinned and production, aliases, redirect destinations and local URLs are rejected', () => {
  for (const baseUrl of ['https://vtpass.com/api','http://sandbox.vtpass.com/api','https://sandbox.vtpass.com.evil/api',
    'https://sandbox.vtpass.com/api?url=x','https://sandbox.vtpass.com@vtpass.com/api','https://127.0.0.1/api']) {
    assert.throws(() => new VtpassSandbox({ ...config, baseUrl }), /SANDBOX_URL_REQUIRED/);
  }
  assert.throws(() => new VtpassSandbox({ ...config, secretKey: '' }), /SANDBOX_KEYS_REQUIRED/);
});

test('catalogue uses GET public headers and normalizes all four supported networks', async () => {
  const provider = new VtpassSandbox(config, async (url, init) => {
    assert.equal(init.method, 'GET');
    assert.equal(init.headers['api-key'], 'fixture-api');
    assert.equal(init.headers['public-key'], 'fixture-public');
    assert.equal(init.headers['secret-key'], undefined);
    assert.equal(init.redirect, 'error');
    assert.equal(new URL(url).origin, 'https://sandbox.vtpass.com');
    return Response.json(url.includes('/services?')
      ? { content: ['mtn-data','glo-data','airtel-data','etisalat-data','airtime'].map(serviceID => ({ serviceID })) }
      : { content: { varations: [{variation_code: 'fixture', name: '1.5GB 30 days', variation_amount: '250.25', fixedPrice: 'Yes'}] } });
  });
  const listed = await provider.services();
  const results = await Promise.all(listed.map(service => provider.variations(service)));
  assert.deepEqual(results.map(([item]) => item.network), ['MTN', 'Glo', 'Airtel', '9mobile']);
  assert.deepEqual(results.map(([item]) => [item.size,item.validity,item.priceKobo]), Array(4).fill(['1.5GB','30 days',25025]));
  assert.equal(kobo('1.001'),null);
  assert.equal(kobo('1e3'),null);
  assert.equal(normalizeBundle('mtn-data',{variation_code:'../pay',name:'Unsafe',variation_amount:'100'}),null);
});

test('purchase and requery use secret headers, a fixed test recipient and the same reference', async () => {
  let attempts = 0;
  const provider = new VtpassSandbox(config, async (url, init) => {
    attempts++;
    assert.equal(init.method,'POST');
    assert.equal(init.headers['secret-key'],'fixture-secret');
    assert.equal(init.headers['public-key'],undefined);
    const args = JSON.parse(init.body);
    assert.equal(args.request_id,ref);
    if (url.endsWith('/pay')) {
      assert.equal(args.phone,TEST_RECIPIENT);
      assert.equal(args.billersCode,TEST_RECIPIENT);
      assert.equal(args.amount,'49.99');
      throw new Error('fixture timeout');
    }
    assert.ok(url.endsWith('/requery'));
    assert.deepEqual(Object.keys(args),['request_id']);
    return Response.json(body('delivered','49.99'));
  });
  assert.match(reference(new Date('2026-12-05T23:30:00Z')), /^202612060030[a-f0-9]{32}$/);
  assert.equal(await provider.purchase(ref,bundle),'unknown');
  assert.equal(attempts,1);
  assert.equal(await provider.requery(ref,4999),'delivered');
  assert.equal(attempts,2);
});

test('only matched, correctly priced delivery settles; explicit failure is a separate state', () => {
  assert.equal(classify(body('delivered'),'other',10000),'unknown');
  assert.equal(classify(body('delivered','99.00'),ref,10000),'unknown');
  assert.equal(classify(body('failed'),ref,10000),'failed');
  assert.equal(classify(body('reversed'),ref,10000),'failed');
  assert.equal(classify(body('initiated'),ref,10000),'pending');
  assert.equal(classify({code:'000'},ref,10000),'unknown');
});

test('only a durable claim can pay; timeout or duplicate can only requery the original reference', async () => {
  let purchaseCount=0, claimed=false;
  const records=[];
  const gateway=async (action, args) => {
    if (action==='claim_purchase') {
      if (claimed) return {code:'EXISTING'};
      claimed=true;
      return {code:'CLAIMED',id:'order'};
    }
    if (action==='claim_requery') return {code:'CLAIMED',reference:ref,priceKobo:4999,attemptNumber:1};
    records.push(args);
    return {code:'RECORDED'};
  };
  const provider={
    purchase:async () => { purchaseCount++; throw new Error('fixture timeout'); },
    requery:async (id,amount) => {
      assert.equal(id,ref);
      assert.equal(amount,4999);
      return 'delivered';
    },
  };
  assert.deepEqual(await Promise.all([
    submitPurchase(gateway,provider,bundle,'key',ref), submitPurchase(gateway,provider,bundle,'key',ref),
  ]),['RECORDED','EXISTING']);
  assert.equal(purchaseCount,1);
  assert.equal(await verifyPurchase(gateway,provider,'order'),'RECORDED');
  assert.deepEqual(records.map(item=>[item.observed,item.attempt_number]),[['unknown',0],['delivered',1]]);
  assert.equal(await submitPurchase(async()=>({code:'DISABLED'}),provider,bundle,'off',ref),'DISABLED');
  assert.equal(purchaseCount,1);
});

test('approved quote accepts only the fixed Airtel 25 MB price, without sending changed quotes', async () => {
  let posted = 0;
  const provider = new VtpassSandbox(config, async () => { posted++; throw new Error('unexpected transport'); });
  assert.equal(isApprovedAirtelQuote(bundle), true);
  for (const changed of [{service:'mtn-data'}, {size:'50 MB'}, {priceKobo:5000}, {fixedPrice:false}]) {
    assert.equal(isApprovedAirtelQuote({...bundle,...changed}), false);
    await assert.rejects(provider.purchase(ref,{...bundle,...changed}), /INVALID_SANDBOX_ORDER/);
  }
  assert.equal(posted,0);
});
