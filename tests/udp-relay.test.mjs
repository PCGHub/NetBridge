import test from 'node:test';
import assert from 'node:assert/strict';
import { createSocket } from 'node:dgram';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

test('loopback RTP relay drops every tenth Opus datagram on the wire', async () => {
  const directory = await mkdtemp(join(tmpdir(),'netbridge-rtp-'));
  const control = join(directory,'control.json');
  const counters = join(directory,'stats.json');
  const sender = createSocket('udp4');
  const sink = createSocket('udp4');
  let relay;
  try {
    await writeFile(control,JSON.stringify({dropEvery:10,delayMs:20,jitterMs:5}));
    sender.bind(0,'127.0.0.1');
    sink.bind(0,'127.0.0.1');
    await Promise.all([once(sender,'listening'),once(sink,'listening')]);
    const reservation = createSocket('udp4');
    reservation.bind(0,'127.0.0.1');
    await once(reservation,'listening');
    const availablePort = reservation.address().port;
    await new Promise(resolve => reservation.close(resolve));
    relay = spawn(process.execPath,['tests/browser/udp-relay.mjs',control,counters,
      String(availablePort),String(sink.address().port)],{stdio:'ignore'});
    const received = [];
    sink.on('message',packet => received.push(packet.readUInt16BE(2)));
    for (let attempt=0; attempt<30; attempt++) {
      if (await readFile(counters,'utf8').catch(() => null)) break;
      await delay(50);
    }
    for (let sequence=1; sequence<=100; sequence++) {
      const packet = Buffer.from([0x80,111,0,0,0,0,0,0,0,0,0,1,0xf8,0xff,0xfe]);
      packet.writeUInt16BE(sequence,2);
      packet.writeUInt32BE(sequence * 960,4);
      sender.send(packet,availablePort,'127.0.0.1');
      await delay(2);
    }
    await delay(350);
    assert.deepEqual(received.sort((a,b) => a-b), Array.from({length:100},(_,i) => i+1).filter(i => i%10));
    assert.deepEqual(JSON.parse(await readFile(counters,'utf8')), {received:100,dropped:10,tcpReceived:0,tcpDropped:0});
  } finally {
    sender.close();
    sink.close();
    if (relay && relay.exitCode === null) {
      relay.kill();
      await once(relay,'exit');
    }
    await rm(directory,{recursive:true,force:true});
  }
});
