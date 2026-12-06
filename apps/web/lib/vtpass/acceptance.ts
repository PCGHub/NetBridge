import type { Bundle, Outcome } from './adapter';

type Gateway = (action: string, parameters?: Record<string, unknown>) => Promise<{
  code: string;
  id?: string;
  reference?: string;
  priceKobo?: number;
  attemptNumber?: number;
}>;

export async function submitPurchase(
  gateway: Gateway, provider: { purchase(reference: string, bundle: Bundle): Promise<Outcome> },
  bundle: Bundle, requestId: string, reference: string,
) {
  const claim = await gateway('claim_purchase', {
    request_id: requestId, bundle: 'vtpass-' + bundle.service + ':' + bundle.code,
    price_kobo: bundle.priceKobo, external_ref: reference,
  });
  if (claim.code !== 'CLAIMED' || !claim.id) return claim.code;
  const reported = await provider.purchase(reference, bundle).catch((): Outcome => 'unknown');
  const observed = reported === 'delivered' ? 'pending' : reported === 'failed' ? 'unknown' : reported;
  const result = await gateway('record', { target: claim.id, observed, attempt_number: 0 });
  return result.code === 'RECORDED' ? 'RECORDED' : 'RECONCILE';
}

export async function verifyPurchase(
  gateway: Gateway, provider: { requery(reference: string, priceKobo: number): Promise<Outcome> }, orderId: string,
) {
  const claim = await gateway('claim_requery', { target: orderId });
  if (claim.code !== 'CLAIMED' || !claim.reference || !claim.priceKobo || !claim.attemptNumber) return claim.code;
  const observed = await provider.requery(claim.reference, claim.priceKobo).catch((): Outcome => 'unknown');
  const result = await gateway('record', { target: orderId, observed, attempt_number: claim.attemptNumber });
  return result.code === 'RECORDED' ? 'RECORDED' : 'RECONCILE';
}
