import { createSocket } from 'node:dgram';
import { createServer, connect } from 'node:net';
import { readFileSync, writeFileSync } from 'node:fs';

// Disposable loopback relay. Deliberately impair RTP/SRTP only, leaving ICE and DTLS intact.
const [control, stats, publicPort = '7882', upstreamPort = '17882', tcpPort, tcpUpstream] = process.argv.slice(2);
const listener = createSocket('udp4');
const peers = new Map();
const metrics = { received: 0, dropped: 0, tcpReceived: 0, tcpDropped: 0 };
let profile = { dropEvery: 0, delayMs: 0, jitterMs: 0 };
let sequence = 0;
function forward(packet, send, tcp = false) {
  if (packet.length < 12 || packet[0] >> 6 !== 2 || (packet[1] >= 192 && packet[1] <= 223)) {
    send(packet);
    return;
  }
  metrics[tcp ? 'tcpReceived' : 'received']++;
  const index = ++sequence;
  if (profile.dropEvery && index % profile.dropEvery === 0) {
    metrics[tcp ? 'tcpDropped' : 'dropped']++;
    return;
  }
  const delay = Math.max(0, profile.delayMs + (index % 3 - 1) * profile.jitterMs);
  if (delay) setTimeout(() => send(packet), delay);
  else send(packet);
}
listener.on('message', (packet, client) => {
  let socket = peers.get(client.port);
  if (!socket) {
    socket = createSocket('udp4');
    socket.on('error', () => {});
    socket.on('message', reply => forward(reply, data => listener.send(data, client.port, '127.0.0.1')));
    peers.set(client.port, socket);
  }
  forward(packet, data => socket.send(data, Number(upstreamPort), '127.0.0.1'));
});
setInterval(() => {
  try { profile = JSON.parse(readFileSync(control,'utf8')); } catch { /* Keep the last complete profile. */ }
  writeFileSync(stats, JSON.stringify(metrics));
}, 200);
listener.bind(Number(publicPort),'127.0.0.1');

// ICE-TCP uses RFC 4571 length-prefixed packets. Drop entire media frames at
// this boundary so TCP retransmission cannot conceal the injected RTP loss.
if (tcpPort && tcpUpstream) createServer(client => {
  const upstream = connect(Number(tcpUpstream), '127.0.0.1');
  function relay(source, destination) {
    let pending = Buffer.alloc(0);
    source.on('data', chunk => {
      pending = Buffer.concat([pending,chunk]);
      while (pending.length >= 2) {
        const length = pending.readUInt16BE() + 2;
        if (pending.length < length) break;
        const frame = pending.subarray(0,length);
        pending = pending.subarray(length);
        forward(frame.subarray(2), () => {
          if (!destination.destroyed) destination.write(frame);
        }, true);
      }
    });
    source.on('error', () => destination.destroy());
    source.on('close', () => destination.destroy());
  }
  relay(client, upstream);
  relay(upstream, client);
}).listen(Number(tcpPort), '127.0.0.1');
