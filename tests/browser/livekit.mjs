import { randomUUID } from 'node:crypto';
import { callerId, recipientId, callRpc, sql } from './call-db.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = 'http://127.0.0.1:3401';
const browser = await chromium.launch({
  executablePath: process.env.NETBRIDGE_CHROMIUM || '/usr/bin/chromium',
  headless: true,
  args: ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],
});
try {
  const caller = await (await browser.newContext()).newPage();
  const recipient = await (await browser.newContext()).newPage();
  await caller.goto(base + '/auth/confirm?type=email&token_hash=fixture-hash');
  await caller.getByRole('heading', { name: 'Account dashboard' }).waitFor();
  await recipient.goto(base + '/account');
  const login = recipient.locator('form').filter({ has: recipient.getByRole('heading', { name: 'Sign in' }) });
  await login.getByLabel('Email').fill('victor@pcgh.online');
  await login.getByLabel('Password').fill('fixture-password');
  await login.getByRole('button',{name:'Sign in'}).click();
  await recipient.getByRole('heading',{name:'Account dashboard'}).waitFor();

  // Confirm that an authenticated caller cannot join before a recipient accepts.
  await caller.goto(base + '/audio-lab?call=00000000-0000-4000-a000-000000000099');
  await caller.getByRole('button',{name:'Join audio room'}).click();
  await caller.getByText('Room admission, signaling, or microphone unavailable').waitFor();

  await sql(`truncate netbridge.call_activations, netbridge.call_presence;
    insert into netbridge.simulated_data_observations values ('${recipientId}','MTN','data_unavailable',0,clock_timestamp());
    insert into netbridge.simulated_data_quotes(product_id,carrier,coverage,amount_kobo,expires_at)
      values ('sim-mtn-100','MTN','unrestricted',10000,clock_timestamp()+interval '5 minutes');`);
  await recipient.context().setOffline(true);
  await caller.goto(base + '/calls');
  await caller.getByLabel('Recipient call address').fill(recipientId);
  const invitedAt = performance.now();
  await caller.getByRole('button',{name:'Send simulated invitation'}).click();
  await caller.getByText('Outgoing · ringing · Recipient reachability unverified · Simulated allocation reserved').waitFor();
  const reservationMs = Math.round(performance.now() - invitedAt);
  const record = JSON.parse(await sql('select row_to_json(a) from netbridge.call_activations a'));
  assert.equal(await callRpc(callerId, 'invite', recipientId, record.request_key), 'OK');
  assert.equal(await sql('select count(*) from netbridge.call_activations'), '1');
  const worker = () => sql('set role netbridge_simulation_worker; select netbridge.process_communication_queue();');
  const settlementAt = performance.now();
  await worker();
  const settlementMs = Math.round(performance.now() - settlementAt);
  const progress = () => caller.getByRole('region', {name:'Activation progress'});
  await caller.reload();
  await progress().getByText('Sponsored allocation: delivered (simulation only)').waitFor();
  await progress().getByText('Recipient presence: Unverified').waitFor();
  assert.equal(await callRpc(recipientId, 'accept', record.id), 'DENIED');
  assert.equal(await sql("select string_agg(event || ':' || amount_kobo, ',' order by event) from netbridge.simulation_ledger"), 'capture:10000,reserve:10000');
  assert.equal(await caller.getByRole('link',{name:'Open audio lab'}).count(), 0);
  const premature = await caller.context().newPage();
  await premature.goto(base + '/audio-lab?call=' + record.id);
  await premature.getByRole('button',{name:'Join audio room'}).click();
  await premature.getByText('Room admission, signaling, or microphone unavailable').waitFor();
  await premature.close();

  const restoredAt = performance.now();
  await recipient.context().setOffline(false);
  await recipient.goto(base + '/calls');
  await recipient.getByText('Recipient presence: Active session reported by server').waitFor();
  const presenceMs = Math.round(performance.now() - restoredAt);
  const acceptAt = performance.now();
  await recipient.getByRole('button',{name:'Accept',exact:true}).click();
  await recipient.getByRole('link',{name:'Open audio lab'}).click();
  await caller.reload();
  await caller.getByRole('link',{name:'Open audio lab'}).click();
  for (const page of [caller,recipient]) {
    await page.getByRole('button',{name:'Join audio room'}).click();
    await page.getByText('Connected to LiveKit',{exact:true}).waitFor({timeout:20000});
  }
  for (const page of [caller,recipient]) {
    await page.locator('section').filter({has:page.getByRole('heading',{name:'Independent LiveKit audio room'})})
      .locator('audio').waitFor({state:'attached',timeout:20000});
    await page.waitForFunction(() => [...document.querySelectorAll('audio')].some(
      element=>element.srcObject instanceof MediaStream && element.srcObject.getAudioTracks().length > 0,
    ));
    assert.ok(await page.getByRole('button',{name:'Leave room'}).isEnabled());
    await page.getByText(/^Room transport bytes [1-9][0-9]*$/).waitFor({timeout:15000});
  }
  console.log('Phase 8B timings (ms)', JSON.stringify({reservationMs, settlementMs, presenceMs,
    acceptanceThroughTwoClientMediaMs:Math.round(performance.now()-acceptAt)}));
  const pages = [caller, recipient];
  const calls = pages.map(page => new URL(page.url()).searchParams.get('call'));
  assert.equal(calls[0], calls[1]);
  const unauthenticated = await browser.newContext();
  const visitor = await unauthenticated.newPage();
  await visitor.goto(caller.url());
  assert.equal(new URL(visitor.url()).pathname, '/account');
  await unauthenticated.close();
  const roomAudio = page => page.locator('section')
    .filter({has:page.getByRole('heading',{name:'Independent LiveKit audio room'})}).locator('audio');
  async function disconnect() {
    await Promise.all(pages.map(page => page.context().setOffline(true)));
    await Promise.all(pages.map(page => page.getByText('Waiting for connectivity').waitFor()));
  }

  const network = await Promise.all(pages.map(page => page.context().newCDPSession(page)));
  for (const cycle of [1, 2]) {
    await disconnect();
    await Promise.all(pages.map(page => page.context().setOffline(false)));
    if (cycle === 2) await Promise.all(network.map(session => session.send('Network.emulateNetworkConditions', {
      offline:false, latency:150, downloadThroughput:12000, uploadThroughput:8000, packetLoss:10,
    })));
    const timings = await Promise.all(pages.map(async (page, index) => {
      const metric = page.getByText(new RegExp('^Audio recovery ' + cycle + ': [0-9]+ ms$'));
      await metric.waitFor({timeout:20000});
      assert.equal(new URL(page.url()).searchParams.get('call'), calls[index]);
      assert.equal(await roomAudio(page).count(), 1);
      await page.getByText(/RTP payload [0-9]+[.][0-9] kb/).waitFor({timeout:15000});
      return [await metric.textContent(), await page.getByText(/RTP payload/).textContent(), await page.getByText(/^Loss /).textContent()];
    }));
    console.log('Measured browser RTP recovery', JSON.stringify(timings));
  }

  await Promise.all(network.map(session => session.send('Network.emulateNetworkConditions', {
    offline:false, latency:0, downloadThroughput:-1, uploadThroughput:-1, packetLoss:0,
  })));
  await disconnect();
  const controlsContext = await browser.newContext({storageState:await caller.context().storageState()});
  const controls=await controlsContext.newPage();
  await controls.goto(base+'/calls');
  await controls.getByRole('button',{name:'Cancel',exact:true}).click();
  await controls.getByText('Outgoing · cancelled',{exact:false}).waitFor();
  await Promise.all(pages.map(page => page.context().setOffline(false)));
  for (const page of pages) {
    await page.getByText('Invitation ended',{exact:true}).waitFor({timeout:22000});
    await page.getByText('Room usage saved.',{exact:true}).waitFor();
    assert.equal(await roomAudio(page).count(), 0);
    assert.ok(await page.getByRole('button',{name:'Join audio room'}).isDisabled());
  }
  const expiredKey = randomUUID();
  assert.equal(await callRpc(callerId,'invite',recipientId,expiredKey), 'OK');
  assert.equal(await callRpc(recipientId,'presence'), 'OK');
  const expired = (await callRpc(recipientId,'state')).calls.find(call => call.state === 'ringing');
  assert.ok(expired);
  assert.equal(await callRpc(recipientId,'accept',expired.id), 'OK');
  await sql("update netbridge.call_activations set expires_at=clock_timestamp()-interval '1 second' where cancelled_at is null");
  await caller.goto(base + '/audio-lab?call=' + expired.id);
  await caller.getByRole('button',{name:'Join audio room'}).click();
  await caller.getByText('Room admission, signaling, or microphone unavailable').waitFor();
  assert.equal(await roomAudio(caller).count(), 0);
  console.log('Local LiveKit verified restricted admission, two-way audio, positive transport bytes, cancellation and usage recording.');
} finally {
  await browser.close();
}
