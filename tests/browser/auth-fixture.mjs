import http from 'node:http';
const user = {
  id: '00000000-0000-4000-a000-000000000001',
  aud: 'authenticated', role: 'authenticated', email: 'test@example.test',
  email_confirmed_at: '2026-12-05T00:00:00Z',
  app_metadata: {}, user_metadata: { role: 'admin' },
  created_at: '2026-12-05T00:00:00Z',
};
const token = ['{"alg":"HS256","typ":"JWT"}', JSON.stringify({ sub:user.id, aal:'aal1', exp: Math.floor(Date.now()/1000)+3600 }), 'fixture'].map(x=>Buffer.from(x).toString('base64url')).join('.');
const session = { access_token:token, token_type:'bearer', expires_in:3600, refresh_token:'local-fixture', user };
let confirmed = false;
http.createServer(async (request, response) => {
  const chunks=[];
  for await (const chunk of request) chunks.push(chunk);
  const body=chunks.length ? JSON.parse(Buffer.concat(chunks)) : {};
  const path=new URL(request.url,'http://127.0.0.1:3900').pathname.replace('/auth/v1','');
  let code=200, data={};
  if(path==='/user' && request.headers.authorization==='Bearer '+token) data=user;
  else if(path==='/rest/v1/rpc/netbridge_simulation_account_summary' && request.headers.authorization==='Bearer '+token) data={
    simulation:true, recipientVerified:true, eligible:true,
    allocations:[{id:'fixture-order',product_id:'sim-mtn-100',state:'delivered',amount_kobo:10000}],
  };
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
