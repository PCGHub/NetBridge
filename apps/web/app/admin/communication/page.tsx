import Link from 'next/link';
import { requireAdmin } from '../../../lib/admin-auth';
import { livekitControl } from '../../../lib/livekit-control.mjs';
import { updateOrdinaryCalls } from './actions';

export const dynamic = 'force-dynamic';

const outcomes: Record<string, string> = {
  OK: 'Communication settings saved.',
  UNCHANGED: 'Communication already had the requested state.',
  STALE: 'Communication settings changed. Review the current state before retrying.',
  MEDIA_UNAVAILABLE: 'Could not verify managed media connectivity.',
  CLEANUP_UNAVAILABLE: 'The cleanup worker has no recent successful check.',
  FINANCIAL_LOCKDOWN_REQUIRED: 'Resumption requires all database financial switches to be disabled.',
  UNAVAILABLE: 'Communication controls are unavailable.',
  INVALID_REQUEST: 'Invalid communication request.',
};

export default async function CommunicationOperations({ searchParams }: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { auth } = await requireAdmin('/admin/communication');
  const { data, error } = await auth.rpc('netbridge_manage_ordinary_calls', { operation: 'status' });
  const state = error ? null : data;
  const managed = !!livekitControl();
  const { result } = await searchParams;
  return <main>
    <nav><Link href="/admin" prefetch={false}>Administration</Link></nav>
    <h1>Communication Operations</h1>
    <p>Manage ordinary calls over existing internet connectivity.</p>
    {result && Object.hasOwn(outcomes, result) && <p role="status">{outcomes[result]}</p>}
    <section className="card">
      <h2>Call readiness</h2>
      <dl>
        <dt>Ordinary calling</dt><dd>{state ? (state.paused ? 'Suspended' : 'Enabled') : 'Unavailable'}</dd>
        <dt>Managed media</dt><dd>{managed ? 'Configured. Connectivity is checked on resume.' : 'Unavailable'}</dd>
        <dt>Room cleanup</dt><dd>{state ? (state.cleanupReady ? 'Recent successful check' : 'No recent successful check') : 'Unavailable'}</dd>
        <dt>Database financial switches</dt><dd>{state ? (state.financialLockdown ? 'Disabled' : 'Review required') : 'Unavailable'}</dd>
      </dl>
      {state && <form action={updateOrdinaryCalls}>
        <input type="hidden" name="revision" value={state.revision} />
        {state.paused && <button name="operation" value="resume"
          disabled={!managed || !state.cleanupReady || !state.financialLockdown}>Resume ordinary calls</button>}
        <button name="operation" value="suspend">Suspend ordinary calls</button>
      </form>}
      <p>Suspension ends active invitations. Emergency shutdown is available in <Link href="/admin/financial">Financial controls</Link>.</p>
    </section>
  </main>;
}
