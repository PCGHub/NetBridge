import test from 'node:test';
import assert from 'node:assert/strict';
import { opusDescription, sampleReports, targetBitrate } from '../apps/web/app/audio-lab/audio-engine.ts';

test('Opus SDP requests mono, DTX and FEC without changing the sample-clock mapping', () => {
  const result = opusDescription({ type: 'offer',
    sdp: 'a=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;usedtx=0;stereo=1\r\n',
  });
  assert.match(result.sdp, /opus\/48000\/2/);
  assert.match(result.sdp, /a=fmtp:111 minptime=10;stereo=0;sprop-stereo=0;usedtx=1;useinbandfec=1/);
});

test('stats distinguish loss, transport bytes, payload rate and outgoing capacity', () => {
  const sending = new Map([
    ['audio', { type: 'outbound-rtp', kind: 'audio', transportId: 'transport', bytesSent: 1500 }],
    ['transport', { id: 'transport', selectedCandidatePairId: 'pair', bytesSent: 3500, bytesReceived: 1700 }],
    ['pair', { currentRoundTripTime: .15, availableOutgoingBitrate: 40000 }],
  ]);
  const receiving = new Map([['audio', { type: 'inbound-rtp', kind: 'audio', packetsReceived: 118, packetsLost: 3, jitter: .01 }]]);
  const { sample } = sampleReports(sending, receiving, { at: performance.now() - 1000, bytes: 500, received: 100, lost: 1 });
  assert.equal(sample.bytes, 5200);
  assert.equal(sample.rttMs, 150);
  assert.equal(sample.jitterMs, 10);
  assert.equal(sample.lossPercent, 10);
  assert.equal(sample.sendCapacityKbps, 40);
  assert.ok(sample.payloadKbps > 0 && sample.payloadKbps <= 8);
  assert.equal(targetBitrate(sample), 10);
  assert.equal(targetBitrate({ ...sample, lossPercent: 25 }), 7);
  assert.equal(targetBitrate({ ...sample, lossPercent: 0 }), 28);
  assert.equal(sampleReports(sending,receiving,{ at:performance.now()-1000,bytes:5000,received:120,lost:4 }).sample.lossPercent, null);
  assert.equal(sampleReports().sample.bytes, null);
});
