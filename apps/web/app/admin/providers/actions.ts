'use server';

import { redirect } from 'next/navigation';
import { financialWritesBlocked } from '../../../lib/financial-write-policy';
import { isApprovedAirtelQuote, reference, validVariation } from '../../../lib/vtpass/adapter';
import { submitPurchase, verifyPurchase } from '../../../lib/vtpass/acceptance';
import { acceptanceGateway, purchasesEnabled, sandboxAdmin, sandboxConsent, sandboxProvider } from '../../../lib/vtpass/server';

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function result(code: string): never {
  const safe = ['RECORDED', 'RECONCILE', 'EXISTING', 'DISABLED', 'LIMIT', 'REQUERY_WAIT', 'SETTLED', 'CONSENT_REQUIRED', 'CONSUMED', 'QUOTE_CHANGED', 'CONSENT_UPDATED'];
  redirect('/admin/providers?result=' + (safe.includes(code) ? code.toLowerCase() : 'denied'));
}

export async function buySandboxBundle(form: FormData) {
  const actor = await sandboxAdmin();
  if (!actor || !purchasesEnabled()) result('DISABLED');
  const selection = form.get('bundle');
  const request = form.get('requestId');
  if (form.get('confirm') !== 'yes' || typeof selection !== 'string' || typeof request !== 'string' || !uuid.test(request)) {
    result('INVALID');
  }
  const [service, code, ...extra] = selection.split(':');
  if (extra.length || service !== 'airtel-data' || !code || !validVariation(code)) result('INVALID');
  const consent = await sandboxConsent('review');
  if (consent.consumed) result('CONSUMED');
  if (!consent.active) result('CONSENT_REQUIRED');
  if (consent.reviewedVariation !== code) result('QUOTE_CHANGED');
  const provider = sandboxProvider();
  const gateway = acceptanceGateway(actor);
  if (!provider || !gateway) result('DISABLED');
  let bundles;
  try {
    bundles = await provider.variations(service);
  } catch {
    result('UNAVAILABLE');
  }
  const bundle = bundles.find(item => item.code === code && isApprovedAirtelQuote(item));
  if (!bundle) result('QUOTE_CHANGED');
  result(await submitPurchase(gateway, provider, bundle, request, reference()));
}

export async function requerySandboxBundle(form: FormData) {
  if (financialWritesBlocked()) result('DISABLED');
  const actor = await sandboxAdmin();
  const target = form.get('orderId');
  if (!actor || typeof target !== 'string' || !uuid.test(target)) result('INVALID');
  const provider = sandboxProvider();
  const gateway = acceptanceGateway(actor);
  if (!provider || !gateway) result('DISABLED');
  result(await verifyPurchase(gateway, provider, target));
}

export async function changeSandboxConsent(form: FormData) {
  const action = form.get('action');
  if (action !== 'enroll' && action !== 'revoke') result('INVALID');
  const response = await sandboxConsent(action, form.get('consent') === 'yes');
  result(response.code === 'OK' ? 'CONSENT_UPDATED' : response.code);
}
