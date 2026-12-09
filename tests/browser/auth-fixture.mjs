import { callerId, recipientId, callRpc, sql, useCallDatabase } from './call-db.mjs';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
const user = {
  id: callerId,
  aud: 'authenticated', role: 'authenticated', email: 'test@example.test',
  email_confirmed_at: '2026-12-05T00:00:00Z',
  app_metadata: {}, user_metadata: { role: 'admin' },
  created_at: '2026-12-05T00:00:00Z',
};
const admin = { ...user, id:recipientId, email:'victor@pcgh.online', app_metadata:{role:'admin'}, factors:[] };
const factorId='00000000-0000-4000-a000-000000000003';
function accessToken(account, aal, session_id = account.id) {
  return ['{"alg":"HS256","typ":"JWT"}', JSON.stringify({sub:account.id,aal,session_id,exp:Math.floor(Date.now()/1000)+3600}), 'fixture']
    .map(value=>Buffer.from(value).toString('base64url')).join('.');
}
const token = accessToken(user,'aal1');
const adminToken = accessToken(admin,'aal1');
const adminStepUpToken = accessToken(admin,'aal2');
function sessionFor(account, access_token) {
  return {access_token,token_type:'bearer',expires_in:3600,refresh_token:'local-fixture',user:account};
}
const session=sessionFor(user,token);
const recoveryAccounts = ['recovery-plain','recovery-mfa'].map((name,index) => ({
  account:{...user,id:'00000000-0000-4000-a000-00000000000'+(7+index),email:name+'@example.test',
    app_metadata:index ? {role:'admin'} : {}, factors:index ? [{id:factorId,status:'verified',factor_type:'totp'}] : []},
  password:'fixture-old-password', recoveryHash:name+'-hash', used:false,
}));
const recoverySessions = new Map();
function issueRecoverySession(test, aal='aal1', id=randomUUID()) {
  const token = accessToken(test.account,aal,id);
  recoverySessions.set(token,{ test, aal, id });
  return sessionFor(test.account,token);
}
let confirmed = false;
let sandboxConsentActive = false;
const callId='00000000-0000-4000-a000-000000000028';
let invitation=null;
let walletEnabled=true;
let callsPaused=false;
let communicationRevision=0;
let labBytes=0;
const numberId='00000000-0000-4000-a000-000000000010';
const deviceId='00000000-0000-4000-a000-000000000011';
let consent=null;
let devices=[];
http.createServer(async (request, response) => {
  const chunks=[];
  for await (const chunk of request) chunks.push(chunk);
  const body=chunks.length ? JSON.parse(Buffer.concat(chunks)) : {};
  const path=new URL(request.url,'http://127.0.0.1:3900').pathname.replace('/auth/v1','');
  let code=200, data={};
  const bearer=request.headers.authorization;
  const isAdmin=bearer==='Bearer '+adminToken || bearer==='Bearer '+adminStepUpToken;
  const recoverySession = recoverySessions.get(bearer?.slice(7));
  const reject = (status,error_code) => { code=status; data={error_code,msg:'Disposable Auth rejection'}; };
  const recoveryAccount = recoveryAccounts.find(test => test.account.email===body.email);
  if (path==='/verify' && body.token_hash==='fixture-expired-hash') reject(403,'otp_expired');
  else if (path==='/verify' && body.type==='recovery' && recoveryAccounts.some(test=>test.recoveryHash===body.token_hash)) {
    const test=recoveryAccounts.find(test=>test.recoveryHash===body.token_hash);
    if (test.used) reject(403,'otp_expired');
    else { test.used=true; data=issueRecoverySession(test); }
  }
  else if (path==='/token' && recoveryAccount) {
    if (body.password!==recoveryAccount.password) reject(400,'invalid_credentials');
    else data=issueRecoverySession(recoveryAccount);
  }
  else if (recoverySession && path==='/user') {
    const { test, aal } = recoverySession;
    if (request.method==='PUT') {
      if (test.account.factors.length && aal!=='aal2') reject(403,'insufficient_aal');
      else if (body.password===test.password) reject(422,'same_password');
      else if (body.password==='fixture-assurance-password') reject(403,'insufficient_aal');
      else if (body.password==='fixture-unavailable-password') reject(503,'unexpected_failure');
      else if (body.password==='fixture-rejected-password') reject(422,'weak_password');
      else { test.password=body.password; data=test.account; }
    } else data=test.account;
  }
  else if (recoverySession && path==='/factors/'+factorId+'/challenge' && recoverySession.test.account.factors.length) {
    data={id:'fixture-recovery-challenge'};
  }
  else if (recoverySession && path==='/factors/'+factorId+'/verify' && recoverySession.test.account.factors.length) {
    if (body.code!=='123456' || body.challenge_id!=='fixture-recovery-challenge') reject(400,'mfa_verification_failed');
    else data=issueRecoverySession(recoverySession.test,'aal2',recoverySession.id);
  }
  else if (recoverySession && path==='/logout') {
    const scope=new URL(request.url,'http://127.0.0.1:3900').searchParams.get('scope');
    for (const [key,item] of recoverySessions) {
      if (item.test===recoverySession.test && (scope==='global' || item.id===recoverySession.id)) recoverySessions.delete(key);
    }
  }
  else if (useCallDatabase && (isAdmin || bearer==='Bearer '+token) && path==='/rest/v1/rpc/netbridge_claim_media_room') {
    const claimId = body.call_id;
    if (typeof claimId !== 'string' || !/^[a-f0-9-]{36}$/i.test(claimId)) {
      code=400;
      data={message:'Invalid fixture call ID'};
    } else {
      data = await sql(`set role authenticated; set request.jwt.claim.sub='${isAdmin ? recipientId : callerId}';
        select public.netbridge_claim_media_room('${claimId}');`);
    }
  }
  else if (useCallDatabase && (isAdmin || bearer==='Bearer '+token)
    && ['/rest/v1/rpc/netbridge_call_action','/rest/v1/rpc/netbridge_call_state'].includes(path)) {
    try {
      data = await callRpc(isAdmin ? recipientId : callerId,
        path.endsWith('_state') ? 'state' : body.action, body.target, body.request_key);
    } catch (error) {
      console.error('Disposable call RPC failed', error.message);
      code=500;
      data={message:'Disposable call RPC failed'};
    }
  }
  else if(path==='/user' && isAdmin) data=admin;
  else if(path==='/user' && bearer==='Bearer '+token) data=user;
  else if(path==='/token' && body.email===admin.email && body.password==='fixture-password') {
    walletEnabled=true;
    callsPaused=false;
    data=sessionFor(admin,adminToken);
  }
  else if(path==='/factors' && isAdmin && body.factor_type==='totp') {
    admin.factors=[{id:factorId,status:'unverified',factor_type:'totp'}];
    data={id:factorId,type:'totp',totp:{secret:'FIXTURESETUPKEY'}};
  }
  else if(path==='/factors/'+factorId+'/challenge' && isAdmin) data={id:'fixture-challenge'};
  else if(path==='/factors/'+factorId+'/verify' && isAdmin && body.code==='123456' && body.challenge_id==='fixture-challenge') {
    admin.factors[0].status='verified';
    data=sessionFor(admin,adminStepUpToken);
  }
  else if(path==='/rest/v1/rpc/netbridge_simulation_account_summary' && request.headers.authorization==='Bearer '+token) data={
    simulation:true, recipientVerified:true, eligible:true,
    allocations:[{id:'fixture-order',product_id:'sim-mtn-100',state:'delivered',amount_kobo:10000}],
  };
  else if(path==='/rest/v1/rpc/netbridge_simulation_account_summary' && bearer==='Bearer '+adminStepUpToken) {
    data={simulation:true,allocations:[{id:'admin-fixture-order',product_id:'fixture-admin-bundle',state:'unknown',amount_kobo:4999}]};
  }
  else if(path==='/rest/v1/rpc/netbridge_recipient_controls' && bearer==='Bearer '+token) {
    data={verifiedNumbers:[{id:numberId,lastFour:'4567'}],consent,devices};
  }
  else if(path==='/rest/v1/rpc/netbridge_update_recipient_controls' && bearer==='Bearer '+token) {
    data='OK';
    if (body.operation==='grant_consent' && body.item_id===numberId) consent={numberId,expiresAt:'2099-01-01T00:00:00Z'};
    else if (body.operation==='revoke_consent') consent=null;
    else if (body.operation==='add_device') devices=[{id:deviceId,alias:body.label}];
    else if (body.operation==='revoke_device' && body.item_id===deviceId) devices=[];
    else data='DENIED';
  }
  else if(path==='/rest/v1/rpc/netbridge_call_action' && (isAdmin || bearer==='Bearer '+token)) {
    data='OK';
    if (body.action==='invite' && !isAdmin && body.target===admin.id) {
      invitation={id:callId,state:'ringing',expires_at:new Date(Date.now()+1800000).toISOString(),recipient_reachable:false,allocation_state:'reserved'};
    } else if (body.action==='accept' && isAdmin && invitation?.state==='ringing') {
      invitation={...invitation,state:'accepted',recipient_reachable:true,allocation_state:'failed'};
    } else if (body.action==='cancel' && invitation) invitation={...invitation,state:'cancelled'};
    else if (body.action!=='presence') data='DENIED';
  }
  else if(path==='/rest/v1/rpc/netbridge_call_state' && (isAdmin || bearer==='Bearer '+token)) {
    data={address:isAdmin ? admin.id : user.id,calls:invitation?[{...invitation,outgoing:!isAdmin}]:[]};
  }
  else if(path==='/rest/v1/rpc/netbridge_vtpass_consent' && bearer==='Bearer '+adminStepUpToken) {
    if (body.action==='enroll' && body.acknowledgement) sandboxConsentActive=true;
    if (body.action==='revoke') sandboxConsentActive=false;
    data={code:'OK',recipient:'08011111111',active:sandboxConsentActive,consumed:false};
  }
  else if(path==='/rest/v1/rpc/netbridge_record_audio_lab' && (isAdmin || bearer==='Bearer '+token)) {
    labBytes+=body.transport_bytes;
    data=body.duration_ms>0;
  }
  else if(path==='/rest/v1/rpc/netbridge_manage_ordinary_calls' && bearer==='Bearer '+adminStepUpToken) {
    let outcome='OK';
    if (body.operation==='suspend') {
      callsPaused=true;
      communicationRevision++;
    }
    if (body.operation==='resume') {
      if (body.expected_revision!==String(communicationRevision)) outcome='STALE';
      else if (walletEnabled) outcome='FINANCIAL_LOCKDOWN_REQUIRED';
      else { callsPaused=false; communicationRevision++; }
    }
    data={outcome,paused:callsPaused,revision:String(communicationRevision),cleanupReady:true,financialLockdown:!walletEnabled};
  }
  else if(path==='/rest/v1/rpc/netbridge_communication_operations' && bearer==='Bearer '+adminStepUpToken) {
    if (body.shutdown) { walletEnabled=false; callsPaused=true; communicationRevision++; }
    data={communicationsPaused:callsPaused,walletEnabled,reservationEnabled:walletEnabled,ringing:0,unknownAllocations:2,
      labSessions:labBytes?1:0,labTransportBytes:labBytes,labDurationMs:1000,simulatedCapturedKobo:12345};
  }
  else if(path==='/rest/v1/rpc/netbridge_request_simulation' && request.headers.authorization==='Bearer '+token) {
    data=body.idempotency_key && body.product_id
      ? {code:'ACCEPTED',id:'fixture-order',productId:body.product_id,state:'reserved',amountKobo:10000}
      : {code:'INVALID_REQUEST'};
  }
  else if(path==='/token' && confirmed && body.email===user.email && body.password==='fixture-password') data=session;
  else if(path==='/signup' || path==='/recover' || path==='/logout') data={};
  else if(path==='/verify' && body.token_hash==='fixture-hash' && ['email','recovery'].includes(body.type)) {
    confirmed=true;
    data=session;
  } else {
    code=401;
    data={error:'invalid_credentials',message:'Fixture denied access'};
  }
  response.writeHead(code,{'content-type':'application/json'}).end(JSON.stringify(data));
}).listen(3900,'127.0.0.1');
