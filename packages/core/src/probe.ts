import { assessConnectivity, type ConnectionType } from './index.js';

export interface ProbeSample {
  ok: boolean;
  ms: number;
}

export function summarizeProbes(samples: readonly ProbeSample[], type: ConnectionType) {
  const successful = samples.filter(sample => sample.ok && Number.isFinite(sample.ms) && sample.ms >= 0);
  const sorted = successful.map(sample => sample.ms).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const latency = !sorted.length ? null : sorted.length % 2
    ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const last = samples.at(-1);
  const reachable = !!last && successful.includes(last);
  const advice = assessConnectivity({ online: reachable, type, latencyMs: latency ?? undefined });
  return {
    reachable,
    latency,
    requestFailureRatio: samples.length ? (samples.length - successful.length) / samples.length : null,
    quality: reachable ? advice.quality : 'unverified',
    mode: advice.mode,
  };
}
