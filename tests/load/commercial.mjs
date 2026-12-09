import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { availableParallelism, totalmem } from 'node:os';
import { promisify } from 'node:util';
import { sql } from '../browser/call-db.mjs';

const container = process.env.NETBRIDGE_BROWSER_DB;
assert.match(container ?? '', /^[a-f0-9]{64}$/, 'Disposable DB fixture is required');
const exec = promisify(execFile);
const probeUrl = 'http://127.0.0.1:3401/api/v1/connectivity/probe';
const percentile = (values, p) => [...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
const round = n => Math.round(n*100)/100;
function report(stage, started, latencies, errors, details={}, ended=performance.now()) {
  const elapsed = (ended-started)/1000;
  console.log('LOAD',JSON.stringify({stage,count:latencies.length,errors,
    errorsPercent:round(100*errors/latencies.length),throughputPerSecond:round(latencies.length/elapsed),
    p50Ms:round(percentile(latencies,.5)),p95Ms:round(percentile(latencies,.95)),p99Ms:round(percentile(latencies,.99)),...details}));
}

async function api(concurrency, cookie) {
  const started=performance.now();
  const cpu=process.cpuUsage();
  const latencies=[];
  let errors=0;
  await Promise.all(Array.from({length:concurrency},(_,worker)=> (async()=>{
    for(let i=0;i<16;i++){
      const id=String(worker*16+i);
      const at=performance.now();
      try {
        const response=await fetch(cookie ? 'http://127.0.0.1:3401/api/v1/account' : probeUrl+'?nonce='+id,
          {headers:cookie?{cookie}:{},signal:AbortSignal.timeout(5000)});
        const body=await response.json();
        if(!response.ok || (cookie ? body.emailVerified!==true : body.nonce!==id)) errors++;
      } catch { errors++; }
      latencies.push(performance.now()-at);
    }
  })()));
  const used=process.cpuUsage(cpu);
  report(cookie?'authenticated account fixture':'connectivity probe',started,latencies,errors,{concurrency,
    clientCpuMs:round((used.user+used.system)/1000),clientRssMiB:round(process.memoryUsage().rss/1048576)});
  assert.equal(errors,0);
}

function postgres(statements,role) {
  return new Promise((resolve,reject)=>{
    const child=spawn('docker',['exec','-i',container,'psql','-XqAt','-U','postgres','-v','ON_ERROR_STOP=1']);
    let output='', errors='';
    child.stdout.setEncoding('utf8').on('data',chunk=>output+=chunk);
    child.stderr.setEncoding('utf8').on('data',chunk=>errors+=chunk);
    child.on('error',reject);
    child.on('close',code=>code===0 ? resolve(output) : reject(new Error(errors)));
    child.stdin.end('set role '+role+';\n\\timing on\n'+statements.join('\n')+'\n');
  });
}

async function batch(stage, statements, role, accept, concurrency=8) {
  const started=performance.now();
  const sample=exec('docker',['stats','--no-stream','--format','{{.CPUPerc}} / {{.MemUsage}}',container])
    .then(result=>result.stdout.trim(),()=>null);
  const groups=await Promise.all(Array.from({length:concurrency},(_,i)=>
    postgres(statements.filter((_,j)=>j%concurrency===i),role)));
  const ended=performance.now();
  const body=groups.join('\n');
  const latencies=[...body.matchAll(/^Time: ([\d.]+) ms/gm)].map(match=>Number(match[1]));
  const results=body.split('\n').filter(line=>line!==''&&!line.startsWith('Time: '));
  const rejected=results.filter(line=>!accept(line)).length;
  const resource=await sample;
  report(stage,started,latencies,rejected,{concurrency,
    emptyTicks:statements.length-results.length,dbCpuAndMemorySnapshot:resource},ended);
  assert.equal(latencies.length,statements.length);
  assert.equal(results.length,statements.length);
  assert.equal(rejected,0);
}

console.log('LOAD environment',JSON.stringify({node:process.version,logicalCpus:availableParallelism(),visibleMemoryMiB:Math.round(totalmem()/1048576)}));
await api(4);
await api(16);
await api(64);
const login=await fetch('http://127.0.0.1:3401/auth/confirm?type=email&token_hash=fixture-hash',{redirect:'manual'});
const cookie=login.headers.getSetCookie().filter(value=>value.startsWith('sb-')).map(value=>value.split(';')[0]).join('; ');
assert.ok(cookie,'Disposable account cookie unavailable');
await api(16,cookie);
await api(64,cookie);

// Synthetic recipients, no external credentials or provider routes.
await sql(`
  truncate netbridge.simulation_ledger, netbridge.simulation_orders, netbridge.call_activations,
    netbridge.vtpass_sandbox_attempts, netbridge.vtpass_acceptance_window;
  delete from netbridge.call_presence;
  delete from netbridge.simulated_data_observations;
  delete from netbridge.simulated_data_quotes;
  insert into auth.users (id,email) select
    ('00000000-0000-4000-a100-' || lpad(i::text,12,'0'))::uuid,
    'load-' || i || '@example.test' from generate_series(1,384) i;
  insert into netbridge.verified_numbers (user_id,msisdn,verified_at)
    select id, '+2348010000' || lpad(row_number() over (order by id)::text,3,'0'), clock_timestamp()
    from auth.users where email like 'load-%' and id::text > '00000000-0000-4000-a100-000000000192';
  insert into netbridge.simulation_recipients (user_id,verified_number_id,consent_until)
    select user_id,id,clock_timestamp()+interval '10 minutes' from netbridge.verified_numbers
    where user_id::text like '00000000-0000-4000-a100-%';
  insert into netbridge.eligibility (user_id,enabled,daily_limit_kobo,monthly_limit_kobo)
    select user_id,true,10000,10000 from netbridge.simulation_recipients where user_id::text like '00000000-0000-4000-a100-%';
  insert into netbridge.simulated_data_observations select user_id,'MTN','data_unavailable',0,clock_timestamp()
    from netbridge.simulation_recipients where user_id::text like '00000000-0000-4000-a100-%';
  insert into netbridge.simulated_data_quotes(product_id,carrier,coverage,amount_kobo,expires_at)
    values ('sim-mtn-100','MTN','unrestricted',10000,clock_timestamp()+interval '5 minutes');
  update netbridge.simulation_wallet set enabled=true,api_enabled=true,communication_paused=false,cooldown_seconds=0,
    budget_kobo=1280000,daily_cap_kobo=1280000,monthly_cap_kobo=1280000 where singleton;
`);
const id = n => '00000000-0000-4000-a100-'+String(n).padStart(12,'0');
const invite = Array.from({length:192},(_,i)=>
  `with actor as materialized (select set_config('request.jwt.claim.sub','${id(i+1)}',true))
   select public.netbridge_call_action('invite','${id(i+193)}','${id(i+385)}') from actor;`);
await batch('reservation and duplicate invitation burst',[...invite,...invite], 'authenticated', line=>line==='OK',16);
assert.equal(await sql('select count(*) from netbridge.call_activations'),'192');
assert.equal(await sql("select count(*) from netbridge.simulation_ledger where event='reserve'"),'128');

await sql(`
with queue as (select id,row_number() over (order by id) as n from netbridge.simulation_orders)
update netbridge.simulation_orders o set scenario=(array['success','failure','delay','uncertain'])[(q.n%4)+1],
  call_requery_outcome=case when q.n%8=3 then 'delivered' end
from queue q where o.id=q.id;`);
const tick=()=> 'select netbridge.process_communication_queue();';
const validRef=line=>/^[a-f0-9-]{36}$/.test(line);
await batch('saturated simulation dispatch',Array.from({length:128},tick),'netbridge_simulation_worker',validRef);
assert.equal(await sql("select count(*) from netbridge.simulation_orders where state in ('pending','unknown')"),'64');
for (let pass=0;pass<4;pass++) {
  // Advance readiness in the disposable database only. Measure work, not cooldown time.
  await sql("update netbridge.simulation_orders set ready_at=clock_timestamp() where state in ('pending','unknown');");
  const count=pass===0?64:16;
  await batch('requery pass '+(pass+1),Array.from({length:count},tick),'netbridge_simulation_worker',validRef,4);
}
assert.equal(await sql("select count(*) from netbridge.simulation_orders where state='unknown' and call_requery_attempts=4"),'16');
assert.equal(await sql("select count(*) from netbridge.simulation_ledger where event='capture'"),'80');
assert.equal(await sql("select count(*) from netbridge.simulation_ledger where event='release'"),'32');
assert.equal(await sql('select netbridge.process_communication_queue()'),'');
