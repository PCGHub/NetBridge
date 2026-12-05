'use server';

import { redirect } from 'next/navigation';
import { isService, reference, validVariation } from '../../../lib/vtpass/adapter';
import { submitPurchase, verifyPurchase } from '../../../lib/vtpass/acceptance';
import { acceptanceGateway, purchasesEnabled, sandboxAdmin, sandboxProvider } from '../../../lib/vtpass/server';

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function result(code: string): never {
  const safe = ['RECORDED', 'RECONCILE', 'EXISTING', 'DISABLED', 'LIMIT', 'REQUERY_WAIT', 'SETTLED'];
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
  if (extra.length || !isService(service) || !code || !validVariation(code)) result('INVALID');
  const provider = sandboxProvider();
  const gateway = acceptanceGateway(actor);
  if (!provider || !gateway) result('DISABLED');
  let bundles;
  try {
    bundles = await provider.variations(service);
  } catch {
    result('UNAVAILABLE');
  }
  const bundle = bundles.find(item => item.code === code && item.fixedPrice);
  if (!bundle) result('INVALID');
  result(await submitPurchase(gateway, provider, bundle, request, reference()));
}

export async function requerySandboxBundle(form: FormData) {
  const actor = await sandboxAdmin();
  const target = form.get('orderId');
  if (!actor || typeof target !== 'string' || !uuid.test(target)) result('INVALID');
  const provider = sandboxProvider();
  const gateway = acceptanceGateway(actor);
  if (!provider || !gateway) result('DISABLED');
  result(await verifyPurchase(gateway, provider, target));
}
