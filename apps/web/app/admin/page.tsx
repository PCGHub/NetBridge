import { redirect } from 'next/navigation';
import { authClient } from '../../lib/auth';

export const dynamic = "force-dynamic";

export default async function Admin() {
  const auth = await authClient();
  if (!auth) redirect('/account');
  const { data: { user } } = await auth.auth.getUser();
  if (!user?.email_confirmed_at) redirect('/account');
  const { data } = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if (user.app_metadata.role !== 'admin') redirect('/dashboard');
  if (data?.currentLevel !== 'aal2') redirect('/admin/mfa');
  return <main>
    <h1>Administration</h1>
    <p>Admin session verified. Budget controls, transaction reconciliation and audit reporting are unavailable here.</p>
  </main>;
}
