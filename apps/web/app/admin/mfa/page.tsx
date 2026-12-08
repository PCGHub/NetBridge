import { redirect } from 'next/navigation';
import { adminDestination, requireAdminIdentity } from '../../../lib/admin-auth';
import { Enrollment, VerifyForm } from './enrollment';

export const dynamic = 'force-dynamic';

export default async function AdminMfa({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { auth } = await requireAdminIdentity();
  const next = adminDestination((await searchParams).next);
  const { data: assurance } = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel === 'aal2') redirect(next);
  const { data, error } = await auth.auth.mfa.listFactors();
  return <main>
    <h1>Administrator verification</h1>
    {error || !data ? <p>Authenticator status is unavailable.</p> : data.totp.length ? (
      <VerifyForm next={next} factors={data.totp.map((factor, index) => ({
        id: factor.id,
        label: factor.friendly_name || 'Authenticator ' + (index + 1),
      }))} />
    ) : data.all.some(factor => factor.status === 'verified')
      ? <p>Contact the recovery operator to use your existing verification method.</p>
      : <Enrollment next={next} />}
  </main>;
}
