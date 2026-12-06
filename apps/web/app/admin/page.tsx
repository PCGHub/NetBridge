import Link from "next/link";
import { redirect } from 'next/navigation';
import { shutDownSimulation } from './communication-actions';
import { authClient } from '../../lib/auth';

export const dynamic = "force-dynamic";

export default async function Admin({ searchParams }: { searchParams: Promise<{ shutdown?: string }> }) {
  const auth = await authClient();
  if (!auth) redirect('/account');
  const { data: { user } } = await auth.auth.getUser();
  if (!user?.email_confirmed_at) redirect('/account');
  const { data } = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if (user.app_metadata.role !== 'admin') redirect('/dashboard');
  if (data?.currentLevel !== 'aal2') redirect('/admin/mfa');
  const { data: operations } = await auth.rpc('netbridge_communication_operations');
  const { shutdown } = await searchParams;
  return <main>
    <h1>Administration</h1>
    <nav><Link href="/admin/providers">VTpass Sandbox diagnostics</Link> · <Link href="/admin/allocation">Intelligent allocation dashboard</Link></nav>
    {shutdown === 'failed' && <p role="alert">Could not confirm simulation shutdown.</p>}
    {shutdown === 'done' && <p role="status">Call activation, simulation wallet and reservation API disabled.</p>}
    {operations ? <>
      <section className="card">
        <h2>Call operations</h2>
        <p>Ringing invitations {operations.ringing} · Unknown allocations {operations.unknownAllocations}</p>
        <p>Calls {operations.communicationsPaused ? 'paused' : 'active'} · Wallet {operations.walletEnabled ? 'on' : 'off'} · Reservations {operations.reservationEnabled ? 'on' : 'off'}</p>
        <form action={shutDownSimulation}><button>Pause calls and disable simulation wallet</button></form>
      </section>
      <section className="card">
        <h2>Usage over the last 30 days</h2>
        <p>Lab sessions {operations.labSessions} · Lab transport bytes {operations.labTransportBytes}</p>
        <p>Lab duration {Math.round(operations.labDurationMs / 1000)} seconds · Simulated debits {operations.simulatedCapturedKobo} kobo</p>
        <p>Lab totals come from browser measurements. Simulated debits have no monetary value.</p>
      </section>
    </> : <p>Communication operations are unavailable.</p>}
  </main>;
}
