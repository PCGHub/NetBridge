import Link from 'next/link';
import { authConfig } from '../../lib/auth-config';
import { login, recover, register } from './actions';

const messages = {
  failed: 'Account access failed. Check your credentials or request a new link.',
  invalid: 'Enter a valid email and, for registration, a password of at least 12 characters.',
  unavailable: 'Account access is unavailable.',
  'check-email': 'If your request can be processed, an email will arrive with the next step.',
  'password-updated': 'Password updated. Sign in again.',
};

export default async function Account({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return <main>
    <Link href="/">NetBridge</Link>
    <h1>Account access</h1>
    {!authConfig() ? <p>Accounts are unavailable in this simulation preview.</p> : <>
      {status && Object.hasOwn(messages, status) && <p role="status">{messages[status as keyof typeof messages]}</p>}
      <div className="grid">
        <form className="card" action={login}>
          <h2>Sign in</h2>
          <label>Email <input name="email" type="email" required autoComplete="email" maxLength={254} /></label>
          <label>Password <input name="password" type="password" required autoComplete="current-password" maxLength={128} /></label>
          <button>Sign in</button>
        </form>
        <form className="card" action={register}>
          <h2>Register</h2>
          <label>Email <input name="email" type="email" required autoComplete="email" maxLength={254} /></label>
          <label>Password <input name="password" type="password" required autoComplete="new-password" minLength={12} maxLength={128} /></label>
          <button>Register</button>
        </form>
        <form className="card" action={recover}>
          <h2>Recover account</h2>
          <label>Email <input name="email" type="email" required autoComplete="email" maxLength={254} /></label>
          <button>Send recovery link</button>
        </form>
      </div>
    </>}
  </main>;
}
