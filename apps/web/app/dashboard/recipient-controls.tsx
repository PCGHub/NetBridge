import type { authClient } from '../../lib/auth';
import { confirmPhoneVerification, startPhoneVerification, updateRecipientControls } from './recipient-actions';

interface Controls {
  verifiedNumbers: { id: string; lastFour: string }[];
  consent: { numberId: string; expiresAt: string } | null;
  devices: { id: string; alias: string }[];
}

export async function RecipientControls({ auth, status }: {
  auth: NonNullable<Awaited<ReturnType<typeof authClient>>>;
  status?: string;
}) {
  const { data, error } = await auth.rpc('netbridge_recipient_controls');
  const controls = data as Controls | null;
  if (error || !controls || !Array.isArray(controls.verifiedNumbers) || !Array.isArray(controls.devices)) {
    return <div className="card"><h2>Recipient consent and devices</h2><p>Account controls are unavailable.</p></div>;
  }
  const otpEnabled = process.env.NETBRIDGE_ENABLE_PHONE_OTP === 'true';
  const showCode = status === 'phone-code' || status === 'phone-code-failed';
  return <>
    <div className="card">
      <h2>Recipient consent</h2>
      {status === 'updated' && <p role="status">Account controls updated.</p>}
      {(status === 'failed' || status === 'phone-code-failed') && <p role="alert">The update could not be completed.</p>}
      {controls.consent ? <form action={updateRecipientControls}>
        <p>Simulated sponsorship consent expires {new Date(controls.consent.expiresAt).toISOString().slice(0, 10)} UTC.</p>
        <button name="operation" value="revoke_consent">Revoke consent</button>
      </form> : <p>No active consent for simulated sponsorship.</p>}
      {controls.verifiedNumbers.length > 0 && <form action={updateRecipientControls}>
        <label>Verified number <select name="itemId">{controls.verifiedNumbers.map(number =>
          <option key={number.id} value={number.id}>Ending in {number.lastFour}</option>,
        )}</select></label>
        <button name="operation" value="grant_consent">Allow simulation for 30 days</button>
      </form>}
      {otpEnabled ? <>
        {!showCode && <form action={startPhoneVerification}>
          <label>Nigerian mobile number <input name="phone" type="tel" placeholder="+2348031234567" required /></label>
          <button>Send verification code</button>
        </form>}
        {showCode && <form action={confirmPhoneVerification}>
          <label>Number used for verification <input name="phone" type="tel" required /></label>
          <label>SMS code <input name="token" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>
          <button>Verify phone</button>
        </form>}
        <form action={updateRecipientControls}><button name="operation" value="sync_phone">Refresh verified number</button></form>
      </> : <p>SMS verification is unavailable in this environment.</p>}
    </div>
    <div className="card">
      <h2>Device labels</h2>
      <p>Use labels to keep track of devices. Removing a label leaves active sessions unchanged.</p>
      {controls.devices.map(device => <form key={device.id} action={updateRecipientControls}>
        <input type="hidden" name="itemId" value={device.id} />
        <span>{device.alias}</span> <button name="operation" value="revoke_device" aria-label={'Remove ' + device.alias}>Remove</button>
      </form>)}
      {controls.devices.length < 10 && <form action={updateRecipientControls}>
        <label>Device label <input name="label" maxLength={64} required /></label>
        <button name="operation" value="add_device">Add device label</button>
      </form>}
    </div>
  </>;
}
