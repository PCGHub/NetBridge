import Link from 'next/link';
import { redirect } from 'next/navigation';
import { authClient } from '../../lib/auth';
import { readSimulationAccount } from '../../lib/simulation-account';
import { DiagnosticsPanel } from '../../components/diagnostics';
import { RecipientControls } from './recipient-controls';
import { logout } from '../account/actions';

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ status?: string; recipient?: string }> }) {
  const auth = await authClient();
  const result = await auth?.auth.getUser();
  const user = result?.data.user;
  if (!auth || !user?.email_confirmed_at) redirect('/account');
  const { status, recipient } = await searchParams;
  const summary = await readSimulationAccount(auth);
  return <main>
    <Link href="/">NetBridge</Link>
    <h1>Account dashboard</h1>
    <nav><Link href="/calls">Call activation</Link> · <Link href="/audio-lab">Audio lab</Link></nav>
    {status === 'logout-failed' && <p role="alert">Sign-out failed. Try again.</p>}
    <div className="grid">
      <div className="card">
        <h2>Profile</h2>
        <p>{user.email}</p>
        <p>Email verified</p>
        <form action={logout}><button>Sign out</button></form>
      </div>
      <DiagnosticsPanel />
      <RecipientControls auth={auth} status={recipient} />
      <div className="card">
        <h2>Simulated sponsorship</h2>
        {summary?.simulation !== true ? <p>Account eligibility and history are unavailable.</p> : <>
          <p>Recipient {summary.recipientVerified ? 'verified with current consent' : 'awaiting verification or consent'}.</p>
          <p>{summary.eligible ? 'Eligible for simulation' : 'Simulation eligibility inactive'}. Reservations use simulation only.</p>
          <h3>Recent allocations</h3>
          {summary.allocations.length === 0 ? <p>No simulated allocations.</p> : <ul>
            {summary.allocations.map(entry =>
              <li key={entry.id}>{entry.product_id} · {entry.state} · {entry.amount_kobo} kobo</li>)}
          </ul>}
        </>}
      </div>
    </div>
  </main>;
}
