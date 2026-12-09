import {test} from 'node:test';import assert from 'node:assert/strict';import {evaluate,scenarios} from './acceptance.mjs';
const base={scenario:'incoming-zero-data',physical:true,runId:'test',consent:true,evidence:['a','b'],balancesVerified:true,wifiDisabled:true,unintendedCharges:false,twoWayAudio:true,reachable:true,durationSeconds:60,bytes:123,recipientZeroBefore:true,deliveryVerified:true,purchaseApproved:true};
test('complete fields not physical certification',()=>assert.equal(evaluate(base).status,'EVIDENCE_FIELDS_COMPLETE'));
for(const key of ['physical','consent','balancesVerified','wifiDisabled','twoWayAudio','deliveryVerified','purchaseApproved'])test('reject missing '+key,()=>assert.equal(evaluate({...base,[key]:false}).status,'INCOMPLETE'));
test('outgoing requires bootstrap',()=>assert.ok(evaluate({...base,scenario:'outgoing-zero-data',callerZeroBefore:true}).missing.includes('independent bootstrap')));
test('duplicate rejects multiple purchases',()=>assert.ok(evaluate({...base,scenario:'duplicate-request',purchaseCount:2}).missing.includes('single purchase')));
test('all empty scenarios incomplete',()=>{for(const scenario of scenarios)assert.equal(evaluate({scenario}).status,'INCOMPLETE')});
