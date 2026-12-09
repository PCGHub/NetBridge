import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { requireAdmin } from '../../../lib/admin-auth';
import { financialWritesBlocked } from '../../../lib/financial-write-policy';
import { sandboxConsent, sandboxProvider, acceptanceGateway, purchasesEnabled } from '../../../lib/vtpass/server';
import { buySandboxBundle, changeSandboxConsent, requerySandboxBundle } from './actions';
import { isApprovedAirtelQuote, type Bundle } from '../../../lib/vtpass/adapter';

export const dynamic = 'force-dynamic';

const messages: Record<string, string> = {
  recorded: 'Sandbox status recorded.',
  reconcile: 'The status is uncertain. Verify the saved request by requery. Do not resubmit.',
  existing: 'This request already exists. Use its saved status.',
  disabled: 'Sandbox writes or their database binding are disabled.',
  limit: 'The sandbox acceptance budget is exhausted.',
  requery_wait: 'Verification is still cooling down or has reached its limit.',
  settled: 'This sandbox transaction is already settled.',
  consent_required: 'Explicit sandbox consent is required.',
  consumed: 'The only purchase attempt for this window has been used.',
  quote_changed: 'The Airtel quote does not match the reviewed ₦49.99 bundle.',
  consent_updated: 'Sandbox consent updated.',
  denied: 'The request could not be completed.',
};
const currency = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' });

interface Attempt {
  id: string;
  product_id: string;
  amount_kobo: number;
  outcome: string;
  requeries: number;
}

export default async function ProviderDiagnostics({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { user } = await requireAdmin('/admin');
  const provider = sandboxProvider();
  const gateway = acceptanceGateway(user.id);
  const writable = !!gateway && purchasesEnabled();
  const consent = await sandboxConsent('review');
  const { result } = await searchParams;
  const history = await gateway?.('list');
  let message = 'Sandbox configuration unavailable.';
  let bundles: Bundle[] = [];
  let unavailable: string[] = [];
  if (provider) {
    try {
      const services = await provider.services();
      const results = await Promise.allSettled(services.map(service => provider.variations(service)));
      bundles = results.flatMap(entry => entry.status === 'fulfilled' ? entry.value : []);
      unavailable = results.flatMap((entry, index) => entry.status === 'rejected' ? [services[index]] : []);
      message = services.length ? 'Sandbox service listing reached.' : 'Sandbox listing returned no supported services.';
    } catch {
      message = 'Sandbox catalogue request failed.';
    }
  }

  const eligibleAirtelQuotes = bundles.filter(isApprovedAirtelQuote);
  const options = eligibleAirtelQuotes.filter(bundle => bundle.code === consent.reviewedVariation);
  return <main>
    <nav><Link href="/admin">Administration</Link></nav>
    <h1>VTpass Sandbox diagnostics</h1>
    <p>{message} Sandbox quotes and outcomes apply to testing only.</p>
    <p>Acceptance writes {writable ? 'available when the database cap is active' : 'disabled'}.</p>
    <section className="card">
      <h2>Read-only approved Airtel quote candidates</h2>
      {eligibleAirtelQuotes.length > 0 ? <ul>{eligibleAirtelQuotes.map(bundle =>
        <li key={bundle.service + ':' + bundle.code}>
          {bundle.network} · {bundle.name} · {currency.format(bundle.priceKobo / 100)} · Variation code <code>{bundle.code}</code>
        </li>,
      )}</ul> : <p>No eligible fixed-price Airtel 25 MB quote at ₦49.99 is currently returned. Leave purchases disabled.</p>}
      <p>Codes are read-only provider identifiers. Recording the reviewed code in the database and enabling any purchase requires a separate authorized acceptance step.</p>
    </section>
    {result && <p role="status">{messages[result] ?? messages.denied}</p>}
    {unavailable.length > 0 && <p>Variation lookup unavailable for {unavailable.join(', ')}.</p>}
    {bundles.length > 0 && <ul>{bundles.map(bundle =>
      <li key={bundle.service + ':' + bundle.code}>
        {bundle.network} · {bundle.name} · {currency.format(bundle.priceKobo / 100)}
        {' · Size '}{bundle.size ?? 'unspecified'}{' · Validity '}{bundle.validity ?? 'unspecified'}
      </li>
    )}</ul>}
    <section className="card">
      <h2>Sandbox recipient consent</h2>
      {consent.code === 'OK' ? <>
        <p>Fixed test recipient {consent.recipient}. Maximum virtual budget ₦50.00. One purchase attempt.</p>
        <p>{consent.consumed ? 'Purchase attempt used' : 'Purchase attempt unused'} · {consent.active ? 'Consent active' : 'Consent inactive'}</p>
        {consent.consentedUntil && <p>Consent expiry {consent.consentedUntil}</p>}
        {consent.revokedAt && <p>Revoked {consent.revokedAt}</p>}
        {!consent.consumed && <form action={changeSandboxConsent}>
          <input type="hidden" name="action" value="enroll" />
          <label><input type="checkbox" name="consent" value="yes" required /> I authorize one virtual VTpass Sandbox test for this fixed recipient.</label>
          <button>Enroll sandbox consent</button>
        </form>}
        {consent.active && <form action={changeSandboxConsent}>
          <input type="hidden" name="action" value="revoke" />
          <button>Revoke sandbox consent</button>
        </form>}
      </> : <p>Sandbox consent is unavailable.</p>}
    </section>
    {writable && consent.active && !consent.consumed && options.length > 0 && <form className="card" action={buySandboxBundle}>
      <input type="hidden" name="requestId" value={randomUUID()} />
      <label>Fixed-price test bundle <select name="bundle" required>{options.map(bundle =>
        <option key={bundle.service + ':' + bundle.code} value={bundle.service + ':' + bundle.code}>
          {bundle.network} · {bundle.name} · {currency.format(bundle.priceKobo / 100)}
        </option>,
      )}</select></label>
      <label><input type="checkbox" name="confirm" value="yes" required /> Use the fixed VTpass sandbox test recipient</label>
      <button>Submit capped sandbox test</button>
    </form>}
    <h2>Sandbox acceptance history</h2>
    {Array.isArray(history?.orders) && history.orders.length ? <ul>{history.orders.map((order: Attempt) =>
      <li key={order.id}>
        {order.product_id} · {currency.format(order.amount_kobo / 100)} · {order.outcome}
        {!financialWritesBlocked() && ['unknown', 'pending'].includes(order.outcome) && order.requeries < 8 && <form action={requerySandboxBundle}>
          <input type="hidden" name="orderId" value={order.id} /><button>Verify original request</button>
        </form>}
      </li>,
    )}</ul> : <p>No sandbox acceptance history available.</p>}
  </main>;
}
