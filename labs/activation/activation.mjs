// Pure simulation planner. No network, SMS, USSD or purchase side effects.
export function planActivation({caller, recipient, policy, now = Date.now()}) {
  const blocked = reason => ({status:'blocked', reason, simulated:true, actions:[]});
  if (!policy?.enabled) return blocked('SHUTDOWN');
  if (!Number.isSafeInteger(now) || now < 0) return blocked('INVALID_TIME');
  if (!caller?.id || !recipient?.id || caller.id === recipient.id) return blocked('INVALID_PARTICIPANTS');
  for (const p of [caller,recipient]) {
    if (!p.verified || !p.consent || !p.eligible) return blocked('NOT_AUTHORIZED');
    if (typeof p.reachable !== 'boolean') return blocked('UNKNOWN_REACHABILITY');
  }
  const actions=[];
  // An offline caller cannot submit a request through an ordinary web app.
  if (!caller.reachable) {
    const channel = caller.wifiAvailable ? 'wifi' : caller.preallocatedUsable ? 'preallocated-data' : policy.approvedUssd ? 'operator-ussd' : policy.approvedSms ? 'operator-sms' : null;
    if (!channel) return blocked('NO_BOOTSTRAP_CHANNEL');
    return {status:'bootstrap-required',simulated:true,actions:[{type:'bootstrap',userId:caller.id,channel},{type:'verify-reachability',userId:caller.id},{type:'reauthenticate-and-replan'}]};
  }
  if (!recipient.reachable) {
    if (!policy.sandboxProvider) return blocked('NO_PROVIDER');
    if (!Number.isSafeInteger(policy.costKobo)||policy.costKobo<=0||!Number.isSafeInteger(policy.remainingKobo)||policy.remainingKobo<policy.costKobo) return blocked('BUDGET_UNAVAILABLE');
    actions.push({type:'request-atomic-reservation',userId:recipient.id,costKobo:policy.costKobo},{type:'simulate-allocation',userId:recipient.id},{type:'reconcile-provider-status'},{type:'verify-reachability',userId:recipient.id});
  }
  actions.push({type:'require-fresh-call-admission'});
  return {status:recipient.reachable?'ready-for-admission':'allocation-required',simulated:true,actions};
}
export function assessDelivery({providerStatus, deviceReachable, authenticated, inviteExpiresAt, now=Date.now()}) {
  if (!Number.isSafeInteger(inviteExpiresAt)||!Number.isSafeInteger(now)||now>=inviteExpiresAt) return 'expired';
  if (providerStatus==='failed') return 'failed';
  if (providerStatus!=='delivered') return 'reconcile';
  if (deviceReachable!==true) return 'await-connectivity';
  return authenticated===true?'ready-for-admission':'await-authentication';
}
