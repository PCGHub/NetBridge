import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser=await chromium.launch({executablePath:process.env.NETBRIDGE_CHROMIUM || '/usr/bin/chromium'});
const base='http://127.0.0.1:3401';
try {
  for (const name of ['recovery-plain','recovery-mfa']) {
    const context=await browser.newContext();
    const page=await context.newPage();
    const other=await browser.newContext();
    const prior=await other.newPage();
    async function login(target,password) {
      await target.goto(base+'/account');
      await target.getByLabel('Email',{exact:true}).fill(name+'@example.test');
      await target.getByRole('button',{name:'Continue',exact:true}).click();
      await target.getByLabel('Password',{exact:true}).fill(password);
      await target.getByRole('button',{name:'Sign in',exact:true}).click();
    }
    // Keep another session open and check global revocation after reset.
    await login(prior,'fixture-old-password');
    await prior.getByRole('heading',{name:'Account dashboard'}).waitFor();
    await prior.goto(base+'/account/recover');
    await prior.getByText(/recovery link or session has expired/).waitFor();

    await page.goto(base+'/auth/confirm?type=recovery&token_hash=fixture-expired-hash');
    await page.getByText(/recovery link or session has expired/).waitFor();
    await page.goto(base+'/auth/confirm?type=recovery&token_hash='+name+'-hash');
    await page.getByText('Recovery account: '+name+'@example.test').waitFor();
    const marker=(await context.cookies()).find(cookie=>cookie.name==='netbridge-recovery');
    assert.ok(marker?.httpOnly);
    await other.addCookies([marker]);
    await prior.goto(base+'/account/recover');
    await prior.getByText(/recovery link or session has expired/).waitFor();
    const update=page.getByRole('button',{name:'Update password',exact:true});
    if (name==='recovery-mfa') {
      assert.equal(await update.count(),0);
      await page.getByLabel('Authenticator code').fill('000000');
      await page.getByRole('button',{name:'Verify authenticator'}).click();
      await page.getByText(/Authenticator verification failed/).waitFor();
      await page.getByLabel('Authenticator code').fill('123456');
      await page.getByRole('button',{name:'Verify authenticator'}).click();
    }
    await update.waitFor();
    async function submit(password,confirmation=password) {
      await page.getByLabel('New password',{exact:true}).fill(password);
      await page.getByLabel('Confirm password',{exact:true}).fill(confirmation);
      await update.click();
    }
    await submit('fixture-new-password','fixture-other-password');
    await page.getByText('The passwords do not match.').waitFor();
    await submit('fixture-old-password');
    await page.getByText(/different from your current password/).waitFor();
    assert.equal(await page.getByText('Password updated. Sign in again.',{exact:true}).count(),0);
    await submit('fixture-rejected-password');
    await page.getByText(/rejected this password as too weak/).waitFor();
    await submit('fixture-assurance-password');
    await page.getByText(/requires additional MFA verification/).waitFor();
    await submit('fixture-unavailable-password');
    await page.getByText(/could not confirm the password update/).waitFor();
    assert.equal(await page.getByText('Password updated. Sign in again.',{exact:true}).count(),0);
    await submit('fixture-new-password');
    await page.getByText('Password updated. Sign in again.',{exact:true}).waitFor();
    assert.ok(!(await context.cookies()).some(cookie=>cookie.name==='netbridge-recovery' || cookie.name.startsWith('sb-')));
    await prior.goto(base+'/dashboard');
    assert.equal(new URL(prior.url()).pathname,'/account');
    await login(page,'fixture-old-password');
    await page.getByText(/Account access failed/).waitFor();
    await login(page,'fixture-new-password');
    await page.getByRole('heading',{name:'Account dashboard'}).waitFor();
    if (name==='recovery-mfa') {
      await page.goto(base+'/admin');
      await page.getByRole('heading',{name:'Administrator verification'}).waitFor();
      await page.getByLabel('Authenticator code').fill('123456');
      await page.getByRole('button',{name:'Verify',exact:true}).click();
      await page.getByRole('heading',{name:'Administration',exact:true}).waitFor();
    }
    await page.goto(base+'/auth/confirm?type=recovery&token_hash='+name+'-hash');
    await page.getByText(/recovery link or session has expired/).waitFor();
    await context.close();
    await other.close();
  }
  const entry=await browser.newPage();
  await entry.goto(base+'/account');
  await entry.getByRole('button',{name:'Sign up here'}).click();
  await entry.getByLabel('Email',{exact:true}).fill('registration@example.test');
  await entry.getByRole('button',{name:'Continue',exact:true}).click();
  await entry.getByLabel('Password',{exact:true}).fill('fixture-signup-password');
  const signup=entry.waitForResponse(r=>new URL(r.url()).pathname==='/account' && r.request().method()==='POST');
  await entry.getByRole('button',{name:'Register',exact:true}).click();
  await signup;
  await entry.getByText(/an email will arrive/).waitFor();
  await entry.route('http://127.0.0.1:3900/auth/v1/authorize?**',route=>
    route.fulfill({status:200,contentType:'text/plain',body:'Disposable Google OAuth initiation'}));
  const authorize=entry.waitForRequest(r=>new URL(r.url()).pathname==='/auth/v1/authorize');
  await entry.getByRole('button',{name:'Sign in with Google'}).click();
  const params=new URL((await authorize).url()).searchParams;
  assert.equal(params.get('provider'),'google');
  assert.equal(params.get('redirect_to'),base+'/auth/confirm');
  assert.ok(params.get('code_challenge'));
  console.log('Dedicated recovery fixtures passed MFA, password update rejections, session revocation and credential rotation.');
} finally {
  await browser.close();
}
