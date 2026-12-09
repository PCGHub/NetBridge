import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { callerId, recipientId, callRpc, sql } from './call-db.mjs';
import assert from 'node:assert/strict';
import { livekitControl, roomName } from '../../apps/web/lib/livekit-control.mjs';
import { AccessToken } from 'livekit-server-sdk';
import { chromium } from 'playwright-core';

const livekit = livekitControl();
const base = 'http://127.0.0.1:3401';
const browser = await chromium.launch({
  executablePath: process.env.NETBRIDGE_CHROMIUM || '/usr/bin/chromium',
  headless: true,
  args: ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],
});
try {
  const caller = await (await browser.newContext()).newPage();
  const recipient = await (await browser.newContext({isMobile:true, hasTouch:true, viewport:{width:390,height:844}})).newPage();
  await caller.goto(base + '/auth/confirm?type=email&token_hash=fixture-hash');
  await caller.getByRole('heading', { name: 'Account dashboard' }).waitFor();
  await recipient.goto(base + '/account');
  await recipient.getByLabel('Email',{exact:true}).fill('victor@pcgh.online');
  await recipient.getByRole('button',{name:'Continue',exact:true}).click();
  await recipient.getByLabel('Password',{exact:true}).fill('fixture-password');
  await recipient.getByRole('button',{name:'Sign in',exact:true}).click();
  await recipient.getByRole('heading',{name:'Account dashboard'}).waitFor();

  // Confirm that an authenticated caller cannot join before a recipient accepts.
  await caller.goto(base + '/audio-lab?call=00000000-0000-4000-a000-000000000099');
  await caller.getByRole('button',{name:'Join audio room'}).click();
  await caller.getByText('Room admission, signaling, or microphone unavailable').waitFor();

  await sql(`truncate netbridge.call_activations, netbridge.call_presence;
    insert into netbridge.simulated_data_observations values ('${recipientId}','MTN','data_unavailable',0,clock_timestamp());
    insert into netbridge.simulated_data_quotes(product_id,carrier,coverage,amount_kobo,expires_at,delivery_scenario)
      values ('sim-mtn-100','MTN','unrestricted',10000,clock_timestamp()+interval '5 minutes','delay');`);
  await recipient.context().setOffline(true);
  await caller.goto(base + '/calls');
  await caller.getByLabel('Recipient call address').fill(recipientId);
  const invitedAt = performance.now();
  await caller.getByRole('button',{name:'Send invitation'}).click();
  await caller.getByText('Outgoing · ringing · Recipient reachability unverified · Simulated allocation reserved').waitFor();
  const reservationMs = Math.round(performance.now() - invitedAt);
  const record = JSON.parse(await sql('select row_to_json(a) from netbridge.call_activations a'));
  assert.equal(await callRpc(callerId, 'invite', recipientId, record.request_key), 'OK');
  assert.equal(await sql('select count(*) from netbridge.call_activations'), '1');
  const worker = () => sql('set role netbridge_simulation_worker; select netbridge.process_communication_queue();');
  const settlementAt = performance.now();
  assert.equal(await worker(), record.order_id);
  const progress = () => caller.getByRole('region', {name:'Activation progress'});
  await caller.reload();
  await progress().getByText('Sponsored allocation: pending (simulation only)').waitFor();
  await progress().getByText('Recipient presence: Unverified').waitFor();
  assert.equal(await worker(), '');
  const delayMs = Number(await sql("select greatest(0, ceil(extract(epoch from (ready_at-clock_timestamp()))*1000)) from netbridge.simulation_orders"));
  await new Promise(resolve => setTimeout(resolve, delayMs));
  assert.equal(await worker(), record.order_id);
  const settlementMs = Math.round(performance.now() - settlementAt);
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
  const navigationAt = performance.now();
  const pages = [caller, recipient];
  const expiries = new Map();
  for (const page of pages) page.on('websocket', socket => {
    const url = new URL(socket.url());
    if (url.origin !== livekit.endpoint || !url.searchParams.has('access_token')) return;
    expiries.set(page, JSON.parse(Buffer.from(url.searchParams.get('access_token').split('.')[1], 'base64url')).exp);
  });
  const navigationMs = await Promise.all(pages.map(async page => {
    if (page === caller) await page.reload();
    await page.getByRole('link',{name:'Open audio lab'}).click();
    await page.getByRole('button',{name:'Join audio room'}).waitFor();
    return Math.round(performance.now() - navigationAt);
  }));
  const joinBoth = async () => Promise.all(pages.map(async page => {
    await page.getByRole('button',{name:'Join audio room'}).click();
    const media = page.locator('[data-media-timings]');
    await media.waitFor({timeout:20000});
    const counters = page.locator('[data-byte-detail]');
    await counters.waitFor({timeout:15000});
    return JSON.parse(await media.getAttribute('data-media-timings'));
  }));
  const initialMedia = [await joinBoth()];
  const acceptanceToBidirectionalMs = Math.round(performance.now()-acceptAt);
  const transport = page => page.locator('[data-byte-detail]').getAttribute('data-byte-detail').then(JSON.parse);
  await Promise.all(pages.map(page => page.waitForFunction(() => {
    const detail = document.querySelector('[data-byte-detail]')?.getAttribute('data-byte-detail');
    return detail && JSON.parse(detail).rtpDownload > 0;
  }, undefined, {timeout:15000})));
  const started = performance.now();
  const first = await Promise.all(pages.map(transport));
  await new Promise(resolve => setTimeout(resolve, 10000));
  const last = await Promise.all(pages.map(transport));
  const transportWindowMs = Math.round(performance.now()-started);
  const receiver = page => page.locator('[data-audio-receiver]').getAttribute('data-audio-receiver').then(JSON.parse);
  const normalCodec = await Promise.all(pages.map(receiver));
  const transportDelta = last.map((endpoint,index) => Object.fromEntries(Object.keys(endpoint)
    .map(key => [key, endpoint[key] == null || first[index][key] == null ? null : endpoint[key]-first[index][key]])));
  assert.ok(transportDelta.every(sample => sample.upload > 0 && sample.download > 0));
  const trials = process.env.NETBRIDGE_PERF_TRIALS === '3' ? 3 : 1;
  for (let trial=1; trial<trials; trial++) {
    await Promise.all(pages.map(page => page.getByRole('button',{name:'Leave room'}).click()));
    initialMedia.push(await joinBoth());
  }
  console.log('Phase 9 timings', JSON.stringify({reservationMs, settlementMs, presenceMs, navigationMs,
    acceptanceToBidirectionalMs, initialMedia, transportWindowMs, transportDelta, normalCodec}));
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
    for (const page of pages) {
      assert.ok(await roomAudio(page).evaluateAll(elements => elements.every(audio => audio.muted)),
        'Retained playback must stay muted during the interruption');
    }
  }

  await recipient.reload();
  await recipient.getByRole('button',{name:'Join audio room'}).click();
  await recipient.getByText('Connected to LiveKit',{exact:true}).waitFor({timeout:20000});
  await roomAudio(recipient).waitFor({state:'attached'});

  const network = await Promise.all(pages.map(page => page.context().newCDPSession(page)));
  const relayControl = process.env.NETBRIDGE_UDP_CONTROL;
  const relayStats = async () => {
    if (!relayControl) return null;
    try { return JSON.parse(await readFile(process.env.NETBRIDGE_UDP_STATS,'utf8')); } catch { return null; }
  };
  const recoveryTrials = process.env.NETBRIDGE_PERF_TRIALS === '20' ? 20 : trials;
  const profiles = (recoveryTrials === 20 ? ['normal','weak','latency','loss'] : ['normal','weak'])
    .flatMap(profile => Array(recoveryTrials).fill(profile));
  for (const [index, profile] of profiles.entries()) {
    const cycle = index + 1;
    const priorExpiry = Math.max(...expiries.values());
    await disconnect();
    if (index === recoveryTrials) {
      // Timers can wake just before the wall-clock second changes. Wait for
      // the actual JWT expiry condition, with a monotonic upper bound.
      const expiryDeadline = performance.now() + 65000;
      while (priorExpiry >= Math.floor(Date.now()/1000) && performance.now() < expiryDeadline) {
        await new Promise(resolve => setTimeout(resolve, Math.min(1000, Math.max(50, (priorExpiry + 1)*1000-Date.now()))));
      }
      assert.ok(priorExpiry < Math.floor(Date.now()/1000), 'Initial token must expire before throttled recovery');
    }
    const before = await relayStats();
    if (relayControl) await writeFile(relayControl, JSON.stringify({
      dropEvery:profile === 'weak' || profile === 'loss' ? 10 : 0,
      delayMs:profile === 'weak' || profile === 'latency' ? 80 : 0,
      jitterMs:profile === 'weak' || profile === 'latency' ? 25 : 0,
    }));
    const restored = recoveryTrials === 20 ? await Promise.all(pages.map(page => page.evaluate(() => performance.now()))) : [];
    await Promise.all(pages.map(page => page.context().setOffline(false)));
    if (recoveryTrials === 20) await Promise.all(network.map(session => session.send('Network.emulateNetworkConditions', {
      offline:false, latency:profile === 'weak' || profile === 'latency' ? 150 : 0,
      downloadThroughput:profile === 'weak' ? 12000 : -1, uploadThroughput:profile === 'weak' ? 8000 : -1,
      connectionType:profile === 'weak' ? 'cellular4g' : 'wifi',
    })));
    if (profile === 'weak' && recoveryTrials !== 20) await Promise.all(network.map(session => session.send('Network.emulateNetworkConditions', {
      offline:false, latency:150, downloadThroughput:12000, uploadThroughput:8000, connectionType:'cellular4g',
    })));
    const timings = await Promise.all(pages.map(async (page, index) => {
      const metric = page.getByText(new RegExp('^Audio recovery ' + cycle + ': [0-9]+ ms$'));
      await metric.waitFor({timeout:20000});
      assert.equal(new URL(page.url()).searchParams.get('call'), calls[index]);
      assert.equal(await roomAudio(page).count(), 1);
      await page.getByText(/RTP payload [0-9]+[.][0-9] kb/).waitFor({timeout:15000});
      const stages = JSON.parse(await metric.getAttribute('data-recovery-stages'));
      if (restored[index] !== undefined) stages.detectionUpperBound = Math.round(stages.onlineAt - restored[index]);
      delete stages.onlineAt;
      return [await metric.textContent(), await page.getByText(/RTP payload/).textContent(), await page.getByText(/^Loss /).textContent(), await receiver(page), stages];
    }));
    const after = await relayStats();
    console.log('Measured browser RTP recovery', JSON.stringify({profile, timings, relay:before && after &&
      Object.fromEntries(Object.keys(after).map(key => [key,after[key]-before[key]]))}));
  }

  if (relayControl) await writeFile(relayControl, JSON.stringify({dropEvery:0, delayMs:0, jitterMs:0}));
  await Promise.all(network.map(session => session.send('Network.emulateNetworkConditions', {
    offline:false, latency:0, downloadThroughput:-1, uploadThroughput:-1, packetLoss:0,
  })));
  const controlsContext = await browser.newContext({storageState:await caller.context().storageState()});
  const controls = await controlsContext.newPage();
  await controls.goto(base+'/calls');
  const priorRoom = roomName(record.id);
  assert.equal((await livekit.service.listParticipants(priorRoom)).length, 2);
  const sibling = 'fixture-unrelated-' + randomUUID();
  await livekit.service.createRoom({name:sibling});
  const outsider = '00000000-0000-4000-a000-000000000097';
  await sql(`insert into auth.users(id,email) values ('${outsider}','outsider@example.test')`);
  assert.equal(await sql(`set role authenticated; set request.jwt.claim.sub='${outsider}';
    select public.netbridge_call_action('cancel','${record.id}');`), 'DENIED');
  assert.equal((await livekit.service.listParticipants(priorRoom)).length, 2);

  // Block Next server actions for attached clients so only the SFU can disconnect them.
  const blockActions = page => page.route('**/audio-lab?*', route =>
    route.request().method() === 'POST' ? route.abort() : route.continue());
  await Promise.all(pages.map(blockActions));
  const tokenFor = async (id, identity = callerId) => {
    const token = new AccessToken(livekit.key,livekit.secret,{identity,ttl:60});
    token.addGrant({roomJoin:true, room:roomName(id)});
    return token.toJwt();
  };
  const previousToken = await tokenFor(record.id);
  const cancelledAt = performance.now();
  const cancel = controls.getByRole('button',{name:'Cancel',exact:true});
  await cancel.waitFor();
  const requested = controls.waitForRequest(request => request.method() === 'POST' && request.postData()?.includes(record.id));
  const [, status] = await Promise.all([
    cancel.click(), requested.then(() => callRpc(recipientId,'cancel',record.id)),
  ]);
  assert.equal(status, 'OK');
  for (const page of pages) {
    await page.getByText('Invitation ended',{exact:true}).waitFor({timeout:15000});
    assert.equal(await roomAudio(page).count(), 0);
  }
  console.log('Provider cancellation observed (ms)', Math.round(performance.now() - cancelledAt));
  assert.equal(await sql("select count(*) from netbridge.audit_logs where action='call_activation:cancel' and target_id='" + record.id + "'"), '1');
  await controls.getByText('Outgoing · cancelled',{exact:false}).waitFor();
  assert.deepEqual(await livekit.service.listRooms([priorRoom]), []);
  assert.equal((await livekit.service.listRooms([sibling])).length, 1);

  // A still-valid join JWT cannot recreate a deleted room on this SFU.
  const probe = await browser.newPage();
  await probe.addScriptTag({path:'node_modules/livekit-client/dist/livekit-client.umd.js'});
  const connectProbe = (token, page = probe) => page.evaluate(async ({endpoint, token}) => {
    const room = new LivekitClient.Room();
    try {
      await room.connect(endpoint,token,{maxRetries:0,websocketTimeout:3000});
      window.callProbe = room;
      return true;
    } catch (error) {
      await room.disconnect();
      return {status:error.status, missingRoom:error.message.includes('requested room does not exist')};
    }
  }, {endpoint:livekit.endpoint, token});
  const replay = JSON.parse(Buffer.from(previousToken.split('.')[1], 'base64url'));
  assert.ok(replay.exp > Math.floor(Date.now()/1000));
  const roomMissing = {status:404, missingRoom:true};
  assert.deepEqual(await connectProbe(previousToken), roomMissing);
  assert.deepEqual(await connectProbe(await tokenFor(randomUUID())), roomMissing);
  console.log('Still-valid replay rejected: HTTP 404 requested room does not exist');

  const acceptFixture = async (create = true) => {
    assert.equal(await callRpc(callerId,'invite',recipientId,randomUUID()), 'OK');
    assert.equal(await callRpc(recipientId,'presence'), 'OK');
    const call = (await callRpc(recipientId,'state')).calls.find(item => item.state === 'ringing');
    assert.ok(call);
    assert.equal(await callRpc(recipientId,'accept',call.id), 'OK');
    if (create) await livekit.service.createRoom({name:roomName(call.id)});
    return call.id;
  };

  for (const mode of ['expiry','shutdown']) {
    const id = await acceptFixture();
    const token = await tokenFor(id);
    assert.equal(await connectProbe(token), true);
    let monitored = probe;
    if (mode === 'expiry') {
      monitored = await browser.newPage();
      await monitored.addScriptTag({path:'node_modules/livekit-client/dist/livekit-client.umd.js'});
      assert.equal(await connectProbe(token, monitored), true);
      await probe.waitForFunction(() => window.callProbe.state === 'disconnected');
      assert.equal((await livekit.service.listParticipants(roomName(id))).filter(p => p.identity === callerId).length, 1);
    }
    const terminalAt = performance.now();
    if (mode === 'expiry') {
      await sql(`update netbridge.call_activations set expires_at=clock_timestamp()-interval '1 second' where id='${id}'`);
    } else {
      const result = await sql(`set role authenticated; set request.jwt.claim.sub='${recipientId}';
        set request.jwt.claims='{"aal":"aal2"}'; select public.netbridge_communication_operations(true);`);
      assert.equal(JSON.parse(result).communicationsPaused, true);
    }
    await monitored.waitForFunction(() => window.callProbe.state === 'disconnected', undefined, {timeout:15000});
    if (monitored !== probe) await monitored.close();
    console.log('Provider ' + mode + ' observed (ms)', Math.round(performance.now() - terminalAt));
    if (mode === 'shutdown') await sql('update netbridge.simulation_wallet set communication_paused=false where singleton');
    assert.deepEqual(await connectProbe(token), roomMissing);
    await controls.goto(base + '/audio-lab?call=' + id);
    await controls.getByRole('button',{name:'Join audio room'}).click();
    await controls.getByText('Room admission, signaling, or microphone unavailable').waitFor();
  }
  const raced = await acceptFixture(false);
  const claim = actor => sql(`set role authenticated; set request.jwt.claim.sub='${actor}';
    select public.netbridge_claim_media_room('${raced}');`);
  assert.equal(await claim(outsider), 'DENIED');
  const claims = await Promise.all([claim(callerId),claim(recipientId)]);
  assert.deepEqual(claims.sort(), ['CREATE','EXISTING']);
  assert.equal(await callRpc(callerId,'cancel',raced), 'OK');
  assert.equal(await claim(callerId), 'DENIED');
  // Model a provider CREATE already in flight at the terminal transition.
  await livekit.service.createRoom({name:roomName(raced)});
  for (let attempt=0; attempt<30; attempt++) {
    if (!(await livekit.service.listRooms([roomName(raced)])).length) break;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.deepEqual(await livekit.service.listRooms([roomName(raced)]), []);
  assert.equal(await claim(recipientId), 'DENIED');
  const interrupted = await acceptFixture(false);
  await recipient.unrouteAll();
  await recipient.goto(base + '/audio-lab?call=' + interrupted);
  await recipient.getByRole('button',{name:'Join audio room'}).click();
  await recipient.getByText('Connected to LiveKit',{exact:true}).waitFor();
  await recipient.context().setOffline(true);
  await recipient.getByText('Waiting for connectivity').waitFor();
  assert.equal(await callRpc(callerId,'cancel',interrupted), 'OK');
  await recipient.context().setOffline(false);
  await recipient.getByText('Invitation ended',{exact:true}).waitFor({timeout:15000});
  assert.equal(await roomAudio(recipient).count(), 0);
  // Exercise ordinary calling through the real resume RPC with all funding disabled.
  const adminScope = `set role authenticated; set request.jwt.claim.sub='${recipientId}';
    set request.jwt.claims='{"aal":"aal2"}';`;
  await sql("update netbridge.simulation_wallet set communication_paused=true,enabled=false,api_enabled=false,vtpass_enabled=false;");
  const revision = await sql(adminScope + "select public.netbridge_manage_ordinary_calls('status')->>'revision';");
  assert.match(revision, /^[0-9]+$/);
  assert.equal(await sql(adminScope + `select public.netbridge_manage_ordinary_calls('resume','${revision}')->>'outcome';`), 'OK');
  const ordinary = await acceptFixture(false);
  await caller.unrouteAll();
  await Promise.all(pages.map(page => page.goto(base + '/audio-lab?call=' + ordinary)));
  await joinBoth();
  assert.equal(await sql(`select order_id is null from netbridge.call_activations where id='${ordinary}'`), 't');
  assert.equal(await sql('select not enabled and not api_enabled and not vtpass_enabled from netbridge.simulation_wallet'), 't');
  assert.equal(await sql(adminScope + "select public.netbridge_manage_ordinary_calls('suspend')->>'outcome';"), 'OK');
  await Promise.all(pages.map(page => page.getByText('Invitation ended',{exact:true}).waitFor()));
  await livekit.service.deleteRoom(sibling);
  console.log('Local LiveKit verified restricted admission, two-way audio, positive transport bytes, provider cancellation, expiry, shutdown and replay denial.');
} finally {
  await browser.close();
}
