import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const browser = await chromium.launch({ executablePath:process.env.NETBRIDGE_CHROMIUM || '/usr/bin/chromium', headless:true, args:['--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'] });
const base = 'http://127.0.0.1:3401';
try {
  for (const viewport of [{width:1365,height:900},{width:390,height:844}]) {
    const context=await browser.newContext({viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500});
    const page=await context.newPage();
    const errors=[];
    const communication = (operation, revision, origin=base) => page.request.post(base+'/api/v1/admin/communication', {
      headers:{origin,'x-netbridge-operation':operation,...(revision ? {'if-match':revision} : {})},
    });
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base);
    await page.getByText('NetBridge reachable',{exact:true}).waitFor({timeout:10000});
    await page.getByText('Real financial writes and purchases are disabled.', {exact:false}).waitFor();
    assert.equal(await page.getByRole('button',{name:/purchase|sponsored data/i}).count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await context.setOffline(true);
    await page.getByText('NetBridge reachability unverified',{exact:true}).waitFor({timeout:5000});
    await context.setOffline(false);
    await page.getByText('NetBridge reachable',{exact:true}).waitFor({timeout:5000});
    const anon=await page.request.get(base+'/api/v1/account');
    assert.equal(anon.status(),401);
    assert.equal((await communication('suspend')).status(),401);
    for (const route of ['/admin', '/admin/financial', '/admin/commercial', '/admin/communication']) {
      await page.goto(base+route);
      assert.equal(new URL(page.url()).pathname,'/account');
    }
    await page.goto(base+'/physical-tests');
    assert.equal(new URL(page.url()).pathname,'/account');
    await page.goto(base+'/dashboard');
    assert.equal(new URL(page.url()).pathname,'/account');
    await page.goto(base+'/auth/confirm?type=email&token_hash=fixture-hash');
    await page.getByRole('heading',{name:'Account dashboard'}).waitFor();
    await page.reload();
    await page.getByText('test@example.test').waitFor();
    await page.goto(base+'/physical-tests');
    await page.getByRole('heading',{name:'Physical acceptance laboratory'}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.getByLabel('Device and browser descriptions').fill('Disposable Chromium fixture');
    const observation = page.getByRole('heading',{name:'Both devices online'}).locator('..');
    await observation.getByLabel('Observed outcome').selectOption('pass');
    await observation.getByLabel('Observed elapsed seconds').fill('1.234');
    await page.getByText('1 of 5 manually marked passed. Not a release certification.').waitFor();
    await page.getByRole('heading',{name:'Carrier-dependent tests — blocked'}).waitFor();
    const received = page.waitForEvent('download');
    await page.getByRole('button',{name:'Export manual observations (JSON)'}).click();
    const exported = JSON.parse(await readFile(await (await received).path(), 'utf8'));
    assert.match(exported.kind,/manual.*not automated certification/);
    assert.match(exported.carrierTests,/blocked/);
    assert.equal(exported.cases[0].outcome,'pass');
    assert.equal(exported.cases[0].seconds,'1.234');
    await page.reload();
    await page.getByText('0 of 5 manually marked passed. Not a release certification.').waitFor();
    await page.goto(base+'/dashboard');
    await page.getByText('SMS verification is unavailable in this environment.').waitFor();
    await page.getByRole('button',{name:'Allow simulation for 30 days'}).click();
    await page.getByRole('button',{name:'Revoke consent'}).waitFor();
    await page.getByRole('button',{name:'Revoke consent'}).click();
    await page.getByText('No active consent for simulated sponsorship.').waitFor();
    await page.getByLabel('Device label',{exact:true}).fill('Test tablet');
    await page.getByRole('button',{name:'Add device label'}).click();
    const remove=page.getByRole('button',{name:'Remove Test tablet'});
    await remove.waitFor();
    await remove.click();
    await remove.waitFor({state:'hidden'});
    await page.getByText('sim-mtn-100 · delivered · 10000 kobo').waitFor();
    const eligibility=await page.request.get(base+'/api/v1/sponsorship/eligibility');
    assert.equal(eligibility.status(),200);
    assert.deepEqual(await eligibility.json(),{eligible:true,verified:true,simulation:true,requestsEnabled:false});
    const path=base+'/api/v1/sponsorship/request';
    const headers={origin:base,'idempotency-key':'fixture-request-001'};
    assert.equal((await page.request.post(path,{data:{productId:'sim-mtn-100'}})).status(),403);
    assert.equal((await page.request.post(path,{headers,data:{productId:'sim-mtn-100',actor:'forged'}})).status(),400);
    const reservation=await page.request.post(path,{headers,data:{productId:'sim-mtn-100'}});
    assert.equal(reservation.status(),202);
    assert.deepEqual(await reservation.json(),{simulation:true,id:'fixture-order',productId:'sim-mtn-100',state:'reserved',amountKobo:10000});
    assert.ok((await context.cookies()).some(cookie=>cookie.name.startsWith('sb-') && cookie.httpOnly));
    await page.goto(base+'/calls');
    await page.getByText('Missing reachability alone never proves', {exact:false}).waitFor();
    await page.getByLabel('Recipient call address').fill('00000000-0000-4000-a000-000000000002');
    await page.getByRole('button',{name:'Send invitation'}).click();
    await page.getByText('Outgoing · ringing', {exact:false}).waitFor();
    await page.reload();
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    await page.getByText('Outgoing · cancelled',{exact:false}).waitFor();
    await page.goto(base+'/audio-lab');
    await page.getByRole('heading',{name:'Local WebRTC loopback'}).waitFor();
    if (process.env.NETBRIDGE_TEST_MEDIA !== 'false') {
      await page.getByRole('button',{name:'Start microphone lab'}).click();
      await page.getByText('Connected locally',{exact:true}).waitFor({timeout:15000}).catch(async error => {
        console.error(await page.locator('main').innerText());
        throw error;
      });
      if (viewport.width > 500) {
        await page.getByRole('button',{name:'Restart local connection'}).click();
        await page.getByText('Connected locally',{exact:true}).waitFor({timeout:15000});
      }
      await page.waitForFunction(()=>[...document.querySelectorAll('dt')].some(
        term=>term.textContent==='WebRTC transport bytes' && /^[1-9][0-9]* bytes$/.test(term.nextElementSibling.textContent),
      ));
      await page.getByRole('button',{name:'Stop',exact:true}).click();
      await page.getByText('Lab usage saved.',{exact:true}).waitFor();
    } else {
      console.log('Loopback media check skipped because ICE is unavailable in this browser runtime.');
    }
    assert.equal((await communication('suspend')).status(),403);
    for (const route of ['/admin', '/admin/financial', '/admin/commercial', '/admin/communication']) {
      await page.goto(base+route);
      assert.equal(new URL(page.url()).pathname,'/dashboard');
    }
    await page.goto(base+'/admin/providers');
    assert.equal(new URL(page.url()).pathname,'/dashboard');
    await page.getByRole('main').getByRole('button',{name:'Sign out'}).click();
    await page.getByRole('heading',{name:'Welcome back'}).waitFor();
    assert.equal((await page.request.get(base+'/api/v1/account')).status(),401);
    await page.getByLabel('Email',{exact:true}).fill('test@example.test');
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.getByLabel('Password',{exact:true}).fill('fixture-password');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByRole('heading',{name:'Account dashboard'}).waitFor();
    await page.goto(base+'/auth/confirm?type=recovery&token_hash=fixture-hash');
    await page.getByRole('heading',{name:'Reset your password'}).waitFor();
    await page.goto(base+'/account');
    await page.getByLabel('Email',{exact:true}).fill('victor@pcgh.online');
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.getByLabel('Password',{exact:true}).fill('fixture-password');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByRole('heading',{name:'Account dashboard'}).waitFor();
    assert.equal((await communication('suspend')).status(),403);
    for (const route of ['/admin/commercial', '/admin', '/admin/communication', '/admin/financial']) {
      await page.goto(base+route);
      assert.equal(new URL(page.url()).pathname,'/admin/mfa');
    }
    await page.getByRole('heading',{name:'Administrator verification'}).waitFor();
    if (viewport.width > 500) {
      await page.getByRole('button',{name:'Set up authenticator'}).click();
      await page.getByText('FIXTURESETUPKEY').waitFor();
      await page.getByLabel('Authenticator code').fill('123456');
      await page.getByRole('button',{name:'Confirm authenticator'}).click();
    } else {
      await page.getByLabel('Authenticator code').fill('000000');
      await page.getByRole('button',{name:'Verify'}).click();
      await page.getByText('Verification failed. Enter a current code.',{exact:true}).waitFor();
      await page.waitForFunction(() => {
        const input = document.querySelector('input[name="code"]');
        return input && input.value === '' && !input.form.querySelector('button').disabled;
      });
      await page.getByLabel('Authenticator code').fill('123456');
      await page.getByRole('button',{name:'Verify'}).click();
    }
    await page.getByRole('heading',{name:'Financial controls',exact:true}).waitFor();
    assert.equal(new URL(page.url()).pathname,'/admin/financial');
    await page.reload();
    await page.getByRole('heading',{name:'Financial controls',exact:true}).waitFor();
    const nav = page.getByRole('navigation', {name: viewport.width > 500 ? 'Main navigation' : 'Mobile navigation'});
    if (viewport.width < 500) await page.getByText('Menu',{exact:true}).click();
    await nav.getByRole('link',{name:'Admin overview'}).click();
    if (viewport.width < 500 && await nav.isVisible()) await page.getByText('Menu',{exact:true}).click();
    await page.getByRole('heading',{name:'Administration',exact:true}).waitFor();
    await page.goto(base+'/admin/commercial');
    await page.getByRole('heading',{name:'Commercial planning laboratory'}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const population = page.getByLabel('Registered users',{exact:true});
    for (const n of [100,1000,10000,100000,500000,1000000]) {
      await population.selectOption(String(n));
      await page.getByRole('heading',{name:'Monthly estimate — '+n.toLocaleString('en-NG')+' registered'}).waitFor();
    }
    await population.selectOption('1000');
    const estimate = page.getByRole('heading',{name:'Monthly estimate — 1,000 registered'}).locator('..');
    await estimate.getByText('5 allocation windows', {exact:false}).waitFor();
    await page.getByLabel('Bundle validity (days)').fill('30');
    await estimate.getByText('1 allocation windows',{exact:false}).waitFor();
    await page.getByLabel('Payment fee (% revenue)',{exact:true}).fill('120');
    assert.equal(await page.getByLabel('Payment fee (% revenue)',{exact:true}).inputValue(),'100');
    await estimate.getByText('Break-even subscription Not available',{exact:false}).waitFor();
    await page.getByRole('button',{name:'Reset assumptions'}).click();
    await page.getByText('Monthly infrastructure tiers',{exact:true}).click();
    await page.getByLabel('1,000 registered (NGN)',{exact:true}).fill('12345');
    await estimate.getByText('Infrastructure ₦12,345',{exact:false}).waitFor();
    await page.goto(base+'/admin');
    await page.getByRole('link',{name:'VTpass Sandbox diagnostics'}).click();
    await page.getByRole('heading',{name:'VTpass Sandbox diagnostics'}).waitFor();
    await page.getByText('Sandbox configuration unavailable.',{exact:false}).waitFor();
    await page.getByText('Acceptance writes disabled.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Submit capped sandbox test'}).count(),0);
    await page.getByText('Fixed test recipient 08011111111.',{exact:false}).waitFor();
    await page.getByRole('checkbox',{name:/I authorize one virtual/}).check();
    await page.getByRole('button',{name:'Enroll sandbox consent'}).click();
    await page.getByRole('button',{name:'Revoke sandbox consent'}).click();
    await page.getByText('Purchase attempt unused · Consent inactive',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Submit capped sandbox test'}).count(),0);
    await page.getByRole('link',{name:'Administration',exact:true}).last().click();
    await page.getByRole('heading',{name:'Usage over the last 30 days'}).waitFor();
    if (viewport.width < 500 && !await nav.isVisible()) await page.getByText('Menu',{exact:true}).click();
    await nav.getByRole('link',{name:'Financial controls'}).click();
    if (viewport.width < 500 && await nav.isVisible()) await page.getByText('Menu',{exact:true}).click();
    await page.getByRole('heading',{name:'Financial controls'}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.getByText('12,345 kobo',{exact:true}).waitFor();
    await page.getByText('fixture-admin-bundle · unknown · 4,999 kobo',{exact:true}).waitFor();
    await page.getByText('VTpass sandbox application write switch disabled.',{exact:true}).waitFor();
    const controls = page.getByRole('heading',{name:'Emergency simulation shutdown'}).locator('..');
    assert.equal(await controls.getByText('Enabled',{exact:true}).count(),3);
    await controls.getByRole('button',{name:'Pause calls and disable simulation wallet'}).click();
    await page.getByRole('status').getByText('Call activation, simulation wallet and reservation API disabled.').waitFor();
    assert.equal(await controls.getByText('Disabled',{exact:true}).count(),3);
    await page.reload();
    assert.equal(await controls.getByText('Disabled',{exact:true}).count(),3);
    await page.goto(base+'/admin/communication');
    await page.getByRole('heading',{name:'Communication Operations'}).waitFor();
    await page.getByText('Suspended',{exact:true}).waitFor();
    assert.equal((await communication('suspend',null,'https://untrusted.example')).status(),403);
    assert.equal((await communication('invalid')).status(),400);
    const revision=await page.locator('input[name=revision]').inputValue();
    if (process.env.NETBRIDGE_TEST_LIVEKIT === 'true') {
      await page.getByRole('button',{name:'Resume ordinary calls'}).click();
      await page.getByText('Enabled',{exact:true}).waitFor();
      await page.getByText('Disabled',{exact:true}).waitFor();
      assert.equal((await communication('resume',revision)).status(),409);
    } else {
      assert.equal((await communication('resume',revision)).status(),503);
      assert.equal(await page.getByRole('button',{name:'Resume ordinary calls'}).isDisabled(),true);
    }
    assert.equal((await communication('suspend')).status(),200);
    await page.reload();
    await page.getByText('Suspended',{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(viewport.width, 'browser, offline recovery and mock auth checks passed');
  }
} finally { await browser.close(); }
