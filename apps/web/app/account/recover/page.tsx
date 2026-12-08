import { redirect } from 'next/navigation';
import { recoveryContext } from '../../../lib/password-recovery';
import { verifyRecoveryFactor } from '../actions';
import { PasswordForm } from './password-form';

export const dynamic = 'force-dynamic';

const messages: Record<string, string> = {
  failed: 'Supabase could not confirm the password update. Try again or request a new recovery link.',
  mismatch: 'The passwords do not match.',
  'password-length': 'Enter a password between 12 and 128 characters.',
  'weak-password': 'Supabase rejected this password as too weak. Choose a different password.',
  'same-password': 'Choose a password different from your current password.',
  'reauthentication-needed': 'Supabase requires a fresh recovery session. Request a new recovery link.',
  'mfa-required': 'Supabase requires additional MFA verification before updating this password.',
  'mfa-failed': 'Authenticator verification failed. Enter a current code from an existing authenticator.',
};

export default async function Recover({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const context = await recoveryContext();
  if (context.status !== 'ready') redirect('/account?status=recovery-' + context.status);
  const { status } = await searchParams;
  return <main style={{display:'grid',placeItems:'center',minHeight:'75vh',padding:'24px 12px'}}>
    <section className="card" style={{width:'100%',maxWidth:460,boxSizing:'border-box',padding:'clamp(20px, 5vw, 40px)'}}>
      <p>PCGH NetBridge</p>
      <h1>Reset your password</h1>
      <p>Recovery account: {context.user.email}</p>
      {status && Object.hasOwn(messages,status) && <p role="alert">{messages[status]}</p>}
      {context.needsMfa ? context.factors.length ? <form className="card" action={verifyRecoveryFactor}>
        <p>Verify your existing authenticator to continue.</p>
        <label>Authenticator <select name="factorId" aria-label="Authenticator" required>
          {context.factors.map((factor,index) => <option key={factor.id} value={factor.id}>
            {factor.friendly_name || 'Authenticator ' + (index + 1)}
          </option>)}
        </select></label>
        <label>Authenticator code <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>
        <button type="submit">Verify authenticator</button>
      </form> : <p role="alert">This account requires MFA and has no supported verified authenticator. Contact your recovery operator.</p>
        : <PasswordForm />}
    </section>
  </main>;
}
