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
  await login.getByLabel('Email').fill('admin@example.test');
  await login.getByLabel('Password').fill('fixture-password');
  await login.getByRole('button',{name:'Sign in'}).click();
  await recipient.getByRole('heading',{name:'Account dashboard'}).waitFor();

  // Confirm that an authenticated caller cannot join before a recipient accepts.
  await caller.goto(base + '/audio-lab?call=00000000-0000-4000-a000-000000000099');
  await caller.getByRole('button',{name:'Join audio room'}).click();
  await caller.getByText('Room admission, signaling, or microphone unavailable').waitFor();

  await caller.goto(base + '/calls');
  await caller.getByLabel('Recipient call address').fill('00000000-0000-4000-a000-000000000002');
  await caller.getByRole('button',{name:'Send simulated invitation'}).click();
  await caller.getByText('Outgoing · ringing',{exact:false}).waitFor();
  await recipient.goto(base + '/calls');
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
  const controls=await caller.context().newPage();
  await controls.goto(base+'/calls');
  await controls.getByRole('button',{name:'Cancel',exact:true}).click();
  await controls.getByText('Outgoing · cancelled',{exact:false}).waitFor();
  for (const page of [caller,recipient]) {
    await page.getByText('Invitation ended',{exact:true}).waitFor({timeout:22000});
    await page.getByText('Room usage saved.',{exact:true}).waitFor();
  }
  console.log('Local LiveKit verified restricted admission, two-way audio, positive transport bytes, cancellation and usage recording.');
} finally {
  await browser.close();
}
