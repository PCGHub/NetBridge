import Link from "next/link";
import { requireAdmin } from '../../lib/admin-auth';

export const dynamic = "force-dynamic";

export default async function Admin() {
  const { auth } = await requireAdmin('/admin');
  const { data: operations } = await auth.rpc('netbridge_communication_operations');
  return <main>
    <h1>Administration</h1>
    <nav><Link href="/admin/financial" prefetch={false}>Financial controls</Link> · <Link href="/admin/providers">VTpass Sandbox diagnostics</Link> · <Link href="/admin/allocation">Intelligent allocation dashboard</Link></nav>
    {operations ? <>
      <section className="card">
        <h2>Call operations</h2>
        <p>Ringing invitations {operations.ringing} · Unknown allocations {operations.unknownAllocations}</p>
        <p>Calls {operations.communicationsPaused === true ? 'paused' : operations.communicationsPaused === false ? 'active' : 'unavailable'} · Wallet {operations.walletEnabled === true ? 'on' : operations.walletEnabled === false ? 'off' : 'unavailable'} · Reservations {operations.reservationEnabled === true ? 'on' : operations.reservationEnabled === false ? 'off' : 'unavailable'}</p>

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
