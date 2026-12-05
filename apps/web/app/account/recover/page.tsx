import { redirect } from 'next/navigation';
import { authClient } from '../../../lib/auth';
import { updatePassword } from '../actions';

export const dynamic = "force-dynamic";

export default async function Recover({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const auth = await authClient();
  const result = await auth?.auth.getUser();
  if (!result?.data.user?.email_confirmed_at) redirect('/account');
  const { status } = await searchParams;
  return <main>
    <h1>Update password</h1>
    {status === 'failed' && <p role="status">Could not update the password. Try a different password or request a new recovery link.</p>}
    <form className="card" action={updatePassword}>
      <label>New password <input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      <button>Update password</button>
    </form>
  </main>;
}
