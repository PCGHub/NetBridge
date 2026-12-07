import Link from 'next/link';
import { redirect } from 'next/navigation';
import { authClient } from '../../lib/auth';
import { PhysicalChecklist } from './physical-checklist';

export const dynamic = 'force-dynamic';

export default async function PhysicalTests() {
  const auth = await authClient();
  const identity = await auth?.auth.getUser();
  if (!auth || !identity?.data.user?.email_confirmed_at) redirect('/account');
  return <main>
    <Link href="/dashboard">Account dashboard</Link>
    <h1>Physical acceptance laboratory</h1>
    <p>Phase 9 · Manual observations only. This worksheet does not run tests, purchase data or change activation settings.</p>
    <PhysicalChecklist />
  </main>;
}
