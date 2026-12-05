import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ executablePath:process.env.NETBRIDGE_CHROMIUM || '/usr/bin/chromium', headless:true, args:['--disable-dev-shm-usage'] });
const base = 'http://127.0.0.1:3401';
try {
  for (const viewport of [{width:1365,height:900},{width:390,height:844}]) {
    const context=await browser.newContext({viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base);
    await page.getByText('NetBridge reachable',{exact:true}).waitFor({timeout:10000});
    assert.ok(await page.getByRole('button',{name:'Request sponsored data'}).isDisabled());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await context.setOffline(true);
    await page.getByText('NetBridge reachability unverified',{exact:true}).waitFor({timeout:5000});
    await context.setOffline(false);
    await page.getByText('NetBridge reachable',{exact:true}).waitFor({timeout:5000});
    const anon=await page.request.get(base+'/api/v1/account');
    assert.equal(anon.status(),401);
    await page.goto(base+'/dashboard');
    assert.equal(new URL(page.url()).pathname,'/account');
    await page.goto(base+'/auth/confirm?type=email&token_hash=fixture-hash');
    await page.getByRole('heading',{name:'Account dashboard'}).waitFor();
    await page.reload();
    await page.getByText('test@example.test').waitFor();
    await page.getByText('sim-mtn-100 · delivered · 10000 kobo').waitFor();
    const eligibility=await page.request.get(base+'/api/v1/sponsorship/eligibility');
    assert.equal(eligibility.status(),200);
    assert.deepEqual(await eligibility.json(),{eligible:true,verified:true,simulation:true,requestsEnabled:false});
    assert.equal((await page.request.post(base+'/api/v1/sponsorship/request')).status(),503);
    assert.ok((await context.cookies()).some(cookie=>cookie.name.startsWith('sb-') && cookie.httpOnly));
    await page.goto(base+'/admin');
    assert.equal(new URL(page.url()).pathname,'/dashboard');
    await page.getByRole('button',{name:'Sign out'}).click();
    await page.getByRole('heading',{name:'Account access'}).waitFor();
    assert.equal((await page.request.get(base+'/api/v1/account')).status(),401);
    const login=page.locator('form').filter({has:page.getByRole('heading',{name:'Sign in'})});
    await login.getByLabel('Email').fill('test@example.test');
    await login.getByLabel('Password').fill('fixture-password');
    await login.getByRole('button',{name:'Sign in'}).click();
    await page.getByRole('heading',{name:'Account dashboard'}).waitFor();
    await page.goto(base+'/auth/confirm?type=recovery&token_hash=fixture-hash');
    await page.getByRole('heading',{name:'Update password'}).waitFor();
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(viewport.width, 'browser, offline recovery and mock auth checks passed');
  }
} finally { await browser.close(); }
