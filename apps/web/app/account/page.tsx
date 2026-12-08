import Link from 'next/link';
import { authConfig } from '../../lib/auth-config';
import { AccountForm } from './account-form';

const messages = {
  failed: 'Account access failed. Check your credentials or request a new link.',
  invalid: 'Enter a valid email and a password of at least 12 characters for registration.',
  unavailable: 'Account access is unavailable.',
  'check-email': 'If your request can be processed, an email will arrive with the next step.',
  'recovery-invalid': 'This recovery link could not be verified. Request a new recovery link.',
  'recovery-expired': 'This recovery link or session has expired or was already used. Request a new recovery link.',
  'recovery-unavailable': 'Password recovery is temporarily unavailable. Try again later.',
  'password-updated-session-warning': 'Password updated. We could not confirm that all sessions ended. Sign in again with your new password.',
  'password-updated': 'Password updated. Sign in again.',
  'google-unavailable': 'Google sign-in is unavailable. Try email instead.',
};

export default async function Account({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return <main style={{display:'grid',placeItems:'center',minHeight:'75vh',padding:'24px 12px'}}>
    <section className="card" style={{width:'100%',maxWidth:460,boxSizing:'border-box',padding:'clamp(20px, 5vw, 40px)'}}>
      <Link href="/">PCGH NetBridge</Link>
      {!authConfig() ? <p>Accounts are unavailable in this simulation preview.</p> : <>
        {status && Object.hasOwn(messages,status) && <p role="status">{messages[status as keyof typeof messages]}</p>}
        <AccountForm />
      </>}
    </section>
  </main>;
}
