import { redirect } from 'next/navigation';
import { authClient } from '../../../lib/auth';
import { PasswordForm } from './password-form';

export const dynamic = "force-dynamic";

export default async function Recover({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const auth = await authClient();
  const result = await auth?.auth.getUser();
  if (!result?.data.user?.email_confirmed_at) redirect('/account');
  const { status } = await searchParams;
  return <main>
    <h1>Update password</h1>
    {status === 'failed' && <p role="status">Could not update the password. Try a different password or request a new recovery link.</p>}
    {status === 'mismatch' && <p role="alert">Passwords must match and contain at least 12 characters.</p>}
    <PasswordForm />
  </main>;
}
