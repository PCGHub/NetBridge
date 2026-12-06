import Link from 'next/link';
import { redirect } from 'next/navigation';
import { authClient } from '../../../lib/auth';

export const dynamic = 'force-dynamic';

// Illustrative expected outcomes from the disposable Phase 6 SQL tests.
// This is not an independent allocation policy or a live engine invocation.
const scenarios = [
  { id:'eligible', name:'Eligible invitation', evidence:'Fresh, data unavailable, 0 MB', quote:'MTN unrestricted, valid', consent:'Active', budget:100000, decision:'RESERVED', outcome:'Captured', events:['Invitation','Reserve 10,000 kobo','Revalidate','Capture 10,000 kobo'], remaining:90000 },
  { id:'unknown', name:'Unknown balance', evidence:'Fresh, data unavailable, unknown MB', quote:'MTN unrestricted, valid', consent:'Active', budget:100000, decision:'NO_VERIFIED_NEED', outcome:'Rejected', events:['Invitation','Reject: balance unknown'], remaining:100000 },
  { id:'stale', name:'Stale evidence', evidence:'60 seconds old, 0 MB', quote:'MTN unrestricted, valid', consent:'Active', budget:100000, decision:'NO_VERIFIED_NEED', outcome:'Rejected', events:['Invitation','Reject: stale evidence'], remaining:100000 },
  { id:'offline', name:'Offline client', evidence:'Offline, 0 MB fixture', quote:'MTN unrestricted, valid', consent:'Active', budget:100000, decision:'NO_VERIFIED_NEED', outcome:'Rejected', events:['Invitation','Reject: offline is not proof of need'], remaining:100000 },
  { id:'restricted', name:'Restricted bundle', evidence:'Fresh, data unavailable, 0 MB', quote:'MTN restricted', consent:'Active', budget:100000, decision:'NO_APPROVED_QUOTE', outcome:'Rejected', events:['Invitation','Reject: restricted coverage'], remaining:100000 },
  { id:'carrier', name:'Carrier mismatch', evidence:'Fresh MTN observation, 0 MB', quote:'Glo unrestricted', consent:'Active', budget:100000, decision:'NO_APPROVED_QUOTE', outcome:'Rejected', events:['Invitation','Reject: incompatible carrier'], remaining:100000 },
  { id:'budget', name:'Insufficient budget', evidence:'Fresh, data unavailable, 0 MB', quote:'MTN unrestricted, valid', consent:'Active', budget:9999, decision:'SIMULATION_LIMIT', outcome:'Rejected', events:['Invitation','Reject: budget below charge'], remaining:9999 },
  { id:'duplicate', name:'Duplicate invitation', evidence:'Fresh, data unavailable, 0 MB', quote:'MTN unrestricted, valid', consent:'Active', budget:100000, decision:'EXISTING', outcome:'One capture only', events:['Invitation','Reserve 10,000 kobo','Duplicate: reuse existing order','Capture once'], remaining:90000 },
  { id:'revoked', name:'Consent revoked after reservation', evidence:'Fresh, data unavailable, 0 MB', quote:'MTN unrestricted, valid', consent:'Revoked before settlement', budget:100000, decision:'RESERVED', outcome:'Released', events:['Invitation','Reserve 10,000 kobo','Consent revoked','Release 10,000 kobo'], remaining:100000 },
  { id:'expired', name:'Quote expires after reservation', evidence:'Fresh, data unavailable, 0 MB', quote:'MTN unrestricted, expires before settlement', consent:'Active', budget:100000, decision:'RESERVED', outcome:'Released', events:['Invitation','Reserve 10,000 kobo','Quote expires','Release 10,000 kobo'], remaining:100000 },
] as const;
const money = (kobo: number) => new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(kobo/100);

export default async function AllocationLab({searchParams}:{searchParams:Promise<{scenario?:string}>}) {
  const auth = await authClient();
  if (!auth) redirect('/account');
  const {data:{user}} = await auth.auth.getUser();
  if (!user?.email_confirmed_at) redirect('/account');
  if (user.app_metadata.role !== 'admin') redirect('/dashboard');
  const {data} = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data?.currentLevel !== 'aal2') redirect('/admin/mfa');
  const {scenario} = await searchParams;
  const selected = scenarios.find(s=>s.id===scenario);
  return <main>
    <nav><Link href="/admin">Administration</Link></nav>
    <h1>Intelligent allocation dashboard</h1>
    <p><strong>Synthetic scenario demonstrator — no live allocation.</strong> Expected outcomes from the local Phase 6 test cases, not execution of the database engine. No provider requests, wallet changes or actual connectivity.</p>
    <section className="card">
      <h2>Scenario laboratory</h2>
      <form method="get">
        <label htmlFor="scenario">Choose a test scenario</label>
        <select id="scenario" name="scenario" defaultValue={selected?.id ?? 'eligible'}>{scenarios.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <button type="submit">Show expected outcome</button>
      </form>
      <p>Fixed illustrative charge: {money(10000)}. Independent of the VTpass sandbox test.</p>
    </section>
    {selected && <>
      <section className="card" aria-live="polite">
        <h2>{selected.name}</h2>
        <p>Expected decision: <code>{selected.decision}</code></p>
        <p><strong>{selected.outcome}</strong></p>
        <dl>
          <dt>Connectivity evidence</dt><dd>{selected.evidence}</dd>
          <dt>Quote</dt><dd>{selected.quote}</dd>
          <dt>Consent</dt><dd>{selected.consent}</dd>
          <dt>Illustrative starting budget</dt><dd>{money(selected.budget)}</dd>
          <dt>Illustrative remaining budget</dt><dd>{money(selected.remaining)}</dd>
          <dt>Illustrative captured amount</dt><dd>{money(selected.budget-selected.remaining)}</dd>
        </dl>
      </section>
      <section className="card"><h2>Expected transaction timeline</h2><ol>{selected.events.map((event,i)=><li key={i}>{event}</li>)}</ol></section>
    </>}
    <section className="card"><h2>Safety boundaries</h2><p>All scenarios are independent, reset on selection, and contain no real recipient details. Hosted allocation is not activated. This page does not check or change live purchase switches.</p></section>
  </main>;
}
