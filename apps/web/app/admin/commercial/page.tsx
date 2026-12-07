import Link from 'next/link';
import { redirect } from 'next/navigation';
import { authClient } from '../../../lib/auth';
import { CommercialCalculator } from './calculator';

export const dynamic = 'force-dynamic';
export default async function CommercialPage() {
  const auth = await authClient();
  if (!auth) redirect('/account');
  const {data:{user}} = await auth.auth.getUser();
  if (!user?.email_confirmed_at) redirect('/account');
  if (user.app_metadata.role !== 'admin') redirect('/dashboard');
  const {data} = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data?.currentLevel !== 'aal2') redirect('/admin/mfa');
  return <main><Link href="/admin">Administration</Link><h1>Commercial planning laboratory</h1>
    <p>Illustrative forecasts only. No billing, purchases, live balances or verified capacity claims.</p>
    <CommercialCalculator />
  </main>;
}
