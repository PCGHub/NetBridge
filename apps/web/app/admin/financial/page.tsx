import Link from 'next/link';
import { requireAdmin } from '../../../lib/admin-auth';
import { purchasesEnabled } from '../../../lib/vtpass/server';
import { shutDownSimulation } from '../communication-actions';

export const dynamic = 'force-dynamic';

type Allocation = { id: string; product_id: string; state: string; amount_kobo: number };

function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value.toLocaleString('en-NG') : 'Unavailable';
}

function kobo(value: unknown) {
  const formatted = count(value);
  return formatted === 'Unavailable' ? formatted : formatted + ' kobo';
}

function switchState(value: unknown) {
  return value === true ? 'Enabled' : value === false ? 'Disabled' : 'Unavailable';
}

export default async function FinancialControls({ searchParams }: {
  searchParams: Promise<{ shutdown?: string }>;
}) {
  const { auth } = await requireAdmin('/admin/financial');
  const [operationsResult, accountResult] = await Promise.all([
    auth.rpc('netbridge_communication_operations'),
    auth.rpc('netbridge_simulation_account_summary'),
  ]);
  const operations = operationsResult.error ? null : operationsResult.data;
  const history: Allocation[] | null = !accountResult.error && Array.isArray(accountResult.data?.allocations)
    ? accountResult.data.allocations : null;
  const { shutdown } = await searchParams;
  const stopped = operations?.communicationsPaused === true
    && operations.walletEnabled === false && operations.reservationEnabled === false;
  return <main>
    <nav><Link href="/admin" prefetch={false}>Administration</Link></nav>
    <h1>Financial controls</h1>
    <p>These backend values describe the simulation. Virtual kobo have no monetary value.</p>
    <section className="card">
      <h2>Simulation budget and ledger</h2>
      <dl>
        <dt>Global simulation budget and spending limits</dt><dd>Unavailable through the authorized read interface</dd>
        <dt>Simulation wallet balance</dt><dd>Unavailable through the authorized read interface</dd>
        <dt>Total reserved</dt><dd>Unavailable through the authorized read interface</dd>
        <dt>Captured over the last 30 days</dt><dd>{kobo(operations?.simulatedCapturedKobo)}</dd>
        <dt>Total released</dt><dd>Unavailable through the authorized read interface</dd>
        <dt>Allocations with unknown outcomes</dt><dd>{count(operations?.unknownAllocations)}</dd>
      </dl>
    </section>
    <section className="card">
      <h2>Provider restrictions</h2>
      <p>Live purchases are prohibited. VTpass is limited to its fixed-recipient sandbox acceptance flow.</p>
      <p>VTpass sandbox application write switch {purchasesEnabled() ? 'enabled, subject to backend approval and caps' : 'disabled'}.</p>
      <Link href="/admin/providers">Provider diagnostics and sandbox history</Link>
    </section>
    <section className="card">
      <h2>Your recent simulated transactions</h2>
      <p>Up to 20 transactions for this signed-in account. The amounts are order values.</p>
      {history === null ? <p>Transaction history is unavailable.</p> : history.length === 0
        ? <p>No simulation transactions returned for this account.</p>
        : <ul>{history.map(order => <li key={order.id}>
          {order.product_id} · {order.state} · {kobo(order.amount_kobo)}
        </li>)}</ul>}
      <Link href="/admin/allocation">Illustrative allocation scenarios</Link>
    </section>
    <section className="card">
      <h2>Emergency simulation shutdown</h2>
      <dl>
        <dt>Call activation</dt><dd>{switchState(
          typeof operations?.communicationsPaused === 'boolean' ? !operations.communicationsPaused : null,
        )}</dd>
        <dt>Simulation wallet</dt><dd>{switchState(operations?.walletEnabled)}</dd>
        <dt>Reservation API</dt><dd>{switchState(operations?.reservationEnabled)}</dd>
      </dl>
      {shutdown === 'failed' && <p role="alert">Could not confirm simulation shutdown.</p>}
      {shutdown === 'done' && (stopped
        ? <p role="status">Call activation, simulation wallet and reservation API disabled.</p>
        : <p role="alert">Could not verify the current simulation shutdown state.</p>)}
      <p>This pauses simulation call activation and disables the simulation wallet and reservation API. The VTpass sandbox write switch is configured separately.</p>
      <form action={shutDownSimulation}><button>Pause calls and disable simulation wallet</button></form>
    </section>
  </main>;
}
