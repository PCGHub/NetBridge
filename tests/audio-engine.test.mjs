import test from 'node:test';
import assert from 'node:assert/strict';
import { audioRecoveryDelays, audioRtpCounts, bidirectionalAudioAdvanced, opusDescription, rtpPayloadBytes, sampleReports, targetBitrate, transportByteCounters } from '../apps/web/app/audio-lab/audio-engine.ts';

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


test('recovery requires advancing RTP in both directions on the same streams', () => {
  const counts = (sent, received, inbound = 'receive') => audioRtpCounts(
    new Map([['send', { id:'send', type:'outbound-rtp', kind:'audio', packetsSent:sent }]]),
    new Map([[inbound, { id:inbound, type:'inbound-rtp', kind:'audio', packetsReceived:received }]]),
  );
  const previous = counts(100, 120);
  assert.equal(bidirectionalAudioAdvanced(previous, counts(110, 130)), true);
  assert.equal(bidirectionalAudioAdvanced(previous, counts(110, 120)), false);
  assert.equal(bidirectionalAudioAdvanced(previous, counts(101, 130, 'replacement')), false);
  assert.equal(bidirectionalAudioAdvanced(previous, counts(1, 2)), false);
  assert.equal(bidirectionalAudioAdvanced(previous, audioRtpCounts()), false);
  assert.deepEqual(audioRecoveryDelays, [0, 300, 700, 1400, 2500]);
});


test('upload and download retain separate transport and RTP counters', () => {
  const sending = new Map([
    ['transport', { id:'transport', type:'transport', bytesSent:300, bytesReceived:200 }],
    ['audio', { type:'outbound-rtp', kind:'audio', bytesSent:180 }],
  ]);
  const receiving = new Map([
    ['transport', { id:'transport', type:'transport', bytesSent:310, bytesReceived:220 }],
    ['audio', { type:'inbound-rtp', kind:'audio', bytesReceived:160 }],
  ]);
  assert.deepEqual([...transportByteCounters(sending, receiving)], [
    ['transport', { upload:310, download:220 }],
  ]);
  assert.deepEqual(rtpPayloadBytes(sending, receiving), { upload:180, download:160 });
  assert.deepEqual(rtpPayloadBytes(sending), { upload:180, download:null });
});
