import Link from 'next/link';
import { redirect } from 'next/navigation';
import { authClient } from '../../lib/auth';
import { CallPanel } from './call-panel';

export const dynamic = 'force-dynamic';

export default async function CallsPage() {
  const auth = await authClient();
  const identity = await auth?.auth.getUser();
  if (!auth || !identity?.data.user?.email_confirmed_at) redirect('/account');
  const { data, error } = await auth.rpc('netbridge_call_state');
  return <main>
    <Link href="/dashboard">Account dashboard</Link>
    <h1>Simulated call activation</h1>
    <p>Invitations use an authenticated internet session. An active recipient session is required for acceptance.</p>
    <p>Automatic data allocation is a local simulation. Missing reachability alone never proves that a recipient has run out of data.</p>
    {error || !data ? <p>Call activation is unavailable.</p> : <CallPanel initial={data} />}
  </main>;
}
