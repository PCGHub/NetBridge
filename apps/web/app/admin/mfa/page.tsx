import { redirect } from 'next/navigation';
import { authClient } from '../../../lib/auth';
import { Enrollment, VerifyForm } from './enrollment';

export const dynamic = 'force-dynamic';

export default async function AdminMfa() {
  const auth = await authClient();
  const identity = await auth?.auth.getUser();
  const user = identity?.data.user;
  if (!auth || !user?.email_confirmed_at) redirect('/account');
  if (user.app_metadata.role !== 'admin') redirect('/dashboard');
  const { data: assurance } = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel === 'aal2') redirect('/admin');
  const { data, error } = await auth.auth.mfa.listFactors();
  return <main>
    <h1>Administrator verification</h1>
    {error || !data ? <p>Authenticator status is unavailable.</p> : data.totp.length ? (
      <VerifyForm factors={data.totp.map((factor, index) => ({
        id: factor.id,
        label: factor.friendly_name || 'Authenticator ' + (index + 1),
      }))} />
    ) : data.all.some(factor => factor.status === 'verified')
      ? <p>Contact the recovery operator to use your existing verification method.</p>
      : <Enrollment />}
  </main>;
}
