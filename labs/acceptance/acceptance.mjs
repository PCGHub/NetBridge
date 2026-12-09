// Offline evidence validator. Never triggers purchases or calls.
export const scenarios=['incoming-zero-data','outgoing-zero-data','both-zero-data','provider-failure','provider-delay','duplicate-request','network-recovery'];
export function evaluate(r){
 const missing=[]; const need=(ok,key)=>{if(!ok)missing.push(key)};
 need(scenarios.includes(r.scenario),'scenario'); need(r.physical===true,'physical devices'); need(typeof r.runId==='string'&&r.runId.length>0,'run ID'); need(r.consent===true,'consent'); need(Array.isArray(r.evidence)&&r.evidence.length>=2&&r.evidence.every(x=>typeof x==='string'&&x.trim()),'evidence references');
 need(r.balancesVerified===true,'carrier balance evidence'); need(r.wifiDisabled===true,'Wi-Fi disabled'); need(r.unintendedCharges===false,'no unintended charges');
 const call=['incoming-zero-data','outgoing-zero-data','both-zero-data','network-recovery'].includes(r.scenario);
 if(call){need(r.twoWayAudio===true,'two-way audio');need(r.reachable===true,'verified reachability');need(Number.isFinite(r.durationSeconds)&&r.durationSeconds>=60,'60-second call');need(Number.isFinite(r.bytes)&&r.bytes>0,'measured bytes');}
 if(r.scenario==='incoming-zero-data'||r.scenario==='both-zero-data')need(r.recipientZeroBefore===true,'recipient zero balance');
 if(r.scenario==='outgoing-zero-data'||r.scenario==='both-zero-data'){need(r.callerZeroBefore===true,'caller zero balance');need(['approved-ussd','approved-sms','operator-bootstrap'].includes(r.bootstrap),'independent bootstrap');}
 if(['incoming-zero-data','outgoing-zero-data','both-zero-data'].includes(r.scenario)){need(r.deliveryVerified===true,'provider delivery');need(r.purchaseApproved===true,'purchase approval');}
 if(r.scenario==='provider-failure')need(r.reservationReleased===true&&r.callAdmitted===false,'failure safely handled');
 if(r.scenario==='provider-delay')need(r.reconciled===true&&r.repeatPurchases===0,'reconciliation without repeat');
 if(r.scenario==='duplicate-request')need(r.purchaseCount===1,'single purchase');
 if(r.scenario==='network-recovery')need(r.recovered===true,'recovery verified');
 return {status:missing.length?'INCOMPLETE':'EVIDENCE_FIELDS_COMPLETE',missing};
}
