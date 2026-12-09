export type Sample = {
  bytes: number | null;
  rttMs: number | null;
  jitterMs: number | null;
  lossPercent: number | null;
  payloadKbps: number | null;
  sendCapacityKbps: number | null;
};
type Counters = { at: number; bytes: number; received: number; lost: number };

function numeric(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function opusDescription(description: RTCSessionDescriptionInit): RTCSessionDescriptionInit {
  const lines = description.sdp?.split('\r\n') ?? [];
  const opus = lines.find(line => /^a=rtpmap:\d+ opus\/48000/i.test(line))?.match(/\d+/)?.[0];
  if (!opus) throw new Error('This browser did not offer Opus audio.');
  const prefix = 'a=fmtp:' + opus + ' ';
  const index = lines.findIndex(line => line.startsWith(prefix));
  const existing = index < 0 ? [] : lines[index].slice(prefix.length).split(';').filter(
    value => !/^(stereo|sprop-stereo|usedtx|useinbandfec)=/i.test(value.trim()),
  );
  const fmtp = prefix + [...existing, 'stereo=0', 'sprop-stereo=0', 'usedtx=1', 'useinbandfec=1'].join(';');
  if (index < 0) lines.splice(lines.findIndex(line => line.startsWith('a=rtpmap:' + opus + ' ')) + 1, 0, fmtp);
  else lines[index] = fmtp;
  return { type: description.type, sdp: lines.join('\r\n') };
}

export async function sampleAudio(sender: RTCPeerConnection, receiver: RTCPeerConnection, previous?: Counters) {
  const [sending, receiving] = await Promise.all([sender.getStats(), receiver.getStats()]);
  return sampleReports(sending, receiving, previous);
}

export function sampleReports(sending?: RTCStatsReport, receiving?: RTCStatsReport, previous?: Counters) {
  const reports = sending ? [...sending.values()] : [];
  const outbound = reports.find(report => report.type === 'outbound-rtp' && report.kind === 'audio');
  const transport = outbound ? sending?.get(outbound.transportId) : null;
  const pair = transport ? sending?.get(transport.selectedCandidatePairId) : null;
  const inbound = (receiving ? [...receiving.values()] : []).find(report => report.type === 'inbound-rtp' && report.kind === 'audio');
  const sent = numeric(transport?.bytesSent);
  const receivedTransport = numeric(transport?.bytesReceived);
  const payload = numeric(outbound?.bytesSent);
  const received = numeric(inbound?.packetsReceived);
  const lost = numeric(inbound?.packetsLost);
  const at = performance.now();
  const counters = payload === null || received === null || lost === null ? undefined : { at, bytes: payload, received, lost };
  const elapsed = counters && previous ? counters.at - previous.at : 0;
  let payloadKbps: number | null = null;
  let lossPercent: number | null = null;
  if (counters && previous && elapsed > 0 && counters.bytes >= previous.bytes && counters.received >= previous.received) {
    payloadKbps = 8 * (counters.bytes - previous.bytes) / elapsed;
    const lostDelta = Math.max(0, counters.lost - previous.lost);
    const packets = counters.received - previous.received + lostDelta;
    if (packets > 0) lossPercent = 100 * lostDelta / packets;
  }
  const rtt = numeric(pair?.currentRoundTripTime);
  const jitter = numeric(inbound?.jitter);
  const capacity = numeric(pair?.availableOutgoingBitrate);
  const sample: Sample = {
    bytes: sent === null || receivedTransport === null ? null : sent + receivedTransport,
    rttMs: rtt === null ? null : rtt * 1000,
    jitterMs: jitter === null ? null : jitter * 1000,
    lossPercent, payloadKbps,
    sendCapacityKbps: capacity === null ? null : capacity / 1000,
  };
  const codec = inbound && receiving?.get(inbound.codecId);
  const receiver = {
    codec: typeof codec?.mimeType === 'string' ? codec.mimeType : null,
    fmtp: typeof codec?.sdpFmtpLine === 'string' ? codec.sdpFmtpLine : null,
    concealedSamples: numeric(inbound?.concealedSamples),
    fecPacketsReceived: numeric(inbound?.fecPacketsReceived),
  };
  return { sample, counters, receiver, transportId: transport?.id as string | undefined };
}

export function targetBitrate(sample: Sample) {
  const { lossPercent: loss, rttMs: rtt, jitterMs: jitter, sendCapacityKbps: capacity } = sample;
  if ((loss ?? 0) >= 15 || (rtt ?? 0) >= 800 || (jitter ?? 0) >= 100 || (capacity ?? Infinity) < 14) return 7;
  if ((loss ?? 0) >= 7 || (rtt ?? 0) >= 400 || (jitter ?? 0) >= 60 || (capacity ?? Infinity) < 22) return 10;
  if ((loss ?? 0) >= 3 || (rtt ?? 0) >= 200 || (jitter ?? 0) >= 30 || (capacity ?? Infinity) < 40) return 16;
  if (loss === null || rtt === null || jitter === null) return 16;
  return 28;
}

export function transportByteCounters(...reports: (RTCStatsReport | undefined)[]) {
  const counters = new Map<string, { upload: number; download: number }>();
  for (const report of reports) {
    for (const entry of report?.values() ?? []) {
      if (entry.type !== 'transport' || typeof entry.id !== 'string') continue;
      const upload = numeric(entry.bytesSent);
      const download = numeric(entry.bytesReceived);
      if (upload !== null && download !== null && upload >= 0 && download >= 0) {
        const prior = counters.get(entry.id);
        counters.set(entry.id, { upload: Math.max(prior?.upload ?? 0, upload),
          download: Math.max(prior?.download ?? 0, download) });
      }
    }
  }
  return counters;
}

export function rtpPayloadBytes(sending?: RTCStatsReport, receiving?: RTCStatsReport) {
  const read = (report: RTCStatsReport | undefined, direction: string, field: string) =>
    numeric(report && [...report.values()].find(entry => entry.type === direction && entry.kind === 'audio')?.[field]);
  return { upload: read(sending, 'outbound-rtp', 'bytesSent'), download: read(receiving, 'inbound-rtp', 'bytesReceived') };
}

export const audioRecoveryDelays = [0, 300, 700, 1400, 2500] as const;

export function audioRtpCounts(sending?: RTCStatsReport, receiving?: RTCStatsReport) {
  const find = (report: RTCStatsReport | undefined, direction: string, field: string) => {
    const stream = report && [...report.values()].find(entry => entry.type === direction && entry.kind === 'audio');
    const packets = numeric(stream?.[field]);
    return packets === null || typeof stream.id !== 'string' ? null : { id: stream.id as string, packets };
  };
  return { outgoing: find(sending, 'outbound-rtp', 'packetsSent'), incoming: find(receiving, 'inbound-rtp', 'packetsReceived') };
}

export function bidirectionalAudioAdvanced(previous: ReturnType<typeof audioRtpCounts>, current: ReturnType<typeof audioRtpCounts>) {
  return (['outgoing', 'incoming'] as const).every(direction => {
    const before = previous[direction];
    const after = current[direction];
    return !!before && !!after && before.id === after.id && after.packets > before.packets;
  });
}
