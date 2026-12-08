import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import { AccessToken } from 'livekit-server-sdk';
import { livekitControl } from '../../apps/web/lib/livekit-control.mjs';

const livekit=livekitControl();
assert.equal(livekit?.endpoint,'ws://127.0.0.1:7880','Disposable SFU required');
const exec=promisify(execFile);
const browser=await chromium.launch({
  executablePath:process.env.NETBRIDGE_CHROMIUM || '/usr/bin/chromium',
  args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],
});
const documentServer=createServer((_,response)=>response.writeHead(200,{'content-type':'text/html'}).end('<body>Media fixture</body>'));
documentServer.listen(0,'127.0.0.1');
await once(documentServer,'listening');
const origin='http://127.0.0.1:'+documentServer.address().port;
const rooms=Array.from({length:2},()=> 'load-'+randomUUID());
try {
  await Promise.all(rooms.map(name=>livekit.service.createRoom({name,maxParticipants:2})));
  const endpoints=await Promise.all(rooms.flatMap(room=>[1,2].map(async index=>{
    const token=new AccessToken(livekit.key,livekit.secret,{identity:'fixture-'+index,ttl:60});
    token.addGrant({roomJoin:true,room});
    const page=await browser.newPage();
    await page.goto(origin);
    await page.addScriptTag({path:'node_modules/livekit-client/dist/livekit-client.umd.js'});
    return {page,token:await token.toJwt()};
  })));
  const started=performance.now();
  const results=await Promise.all(endpoints.map(({page,token})=>page.evaluate(async ({endpoint,token})=>{
    const at=performance.now();
    const room=new LivekitClient.Room();
    window.fixtureRoom=room;
    let incoming;
    room.on(LivekitClient.RoomEvent.TrackSubscribed,track=>{if(track.kind==='audio')incoming=track;});
    await room.connect(endpoint,token,{maxRetries:0});
    const outgoing=(await room.localParticipant.setMicrophoneEnabled(true)).track;
    for(let i=0;i<100;i++){
      const [send,receive]=await Promise.all([outgoing.getRTCStatsReport(),incoming?.getRTCStatsReport()]);
      const sent=[...(send?.values()??[])].some(v=>v.type==='outbound-rtp'&&v.packetsSent>0);
      const received=[...(receive?.values()??[])].some(v=>v.type==='inbound-rtp'&&v.packetsReceived>0);
      if(sent&&received)return Math.round(performance.now()-at);
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    return null;
  },{endpoint:livekit.endpoint,token})));
  const elapsed=(performance.now()-started)/1000;
  const sfu=process.env.NETBRIDGE_TEST_SFU_ID;
  const stats=sfu ? (await exec('docker',['stats','--no-stream','--format','{{.CPUPerc}} / {{.MemUsage}}',sfu])).stdout.trim() : null;
  const timings=results.filter(n=>n!==null).sort((a,b)=>a-b);
  console.log('LOAD',JSON.stringify({stage:'concurrent SFU media',rooms:rooms.length,endpoints:endpoints.length,
    errors:endpoints.length-timings.length,timings,p50Ms:timings[Math.ceil(timings.length*.5)-1],
    p95Ms:timings.at(-1),p99Ms:timings.at(-1),admittedEndpointsPerSecond:Number((timings.length/elapsed).toFixed(2)),
    sfuCpuAndMemorySnapshot:stats}));
  assert.equal(timings.length,endpoints.length);
} finally {
  await browser.close();
  documentServer.close();
  await Promise.all(rooms.map(name=>livekit.service.deleteRoom(name)));
}
