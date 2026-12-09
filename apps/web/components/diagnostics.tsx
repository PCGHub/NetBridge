'use client';

import { useEffect, useRef, useState } from 'react';
import { summarizeProbes, type ConnectionType, type ProbeSample } from '@netbridge/core';

export function DiagnosticsPanel() {
  const outageStarted = useRef<number | null>(null);
  const [samples, setSamples] = useState<ProbeSample[]>([]);
  const [type, setType] = useState<ConnectionType>('unknown');
  const [recovery, setRecovery] = useState<{ outages: number; recoveries: number; lastMs: number | null }>({ outages: 0, recoveries: 0, lastMs: null });
  const [retry, setRetry] = useState(0);
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let active: AbortController | undefined;
    let disposed = false;
    const connection = (navigator as Navigator & { connection?: EventTarget & { type?: string } }).connection;

    async function probe() {
      const current = new AbortController();
      active = current;
      const nonce = String(Date.now());
      const started = performance.now();
      let ok = false;
      try {
        const response = await fetch('/api/v1/connectivity/probe?nonce=' + nonce, {
          cache: 'no-store', credentials: 'same-origin', redirect: 'error',
          signal: AbortSignal.any([current.signal, AbortSignal.timeout(4000)]),
        });
        if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
          const body = await response.json();
          ok = body.nonce === nonce && body.service === 'netbridge-probe';
        }
      } catch {
        // A timeout or unexpected response leaves reachability unverified.
      }
      if (disposed || current.signal.aborted) return;
      recordReachability(ok);
      setSamples(previous => [...previous, { ok, ms: performance.now() - started }].slice(-5));
      timer = setTimeout(probe, ok ? 30000 : 10000);
    }

    function recordReachability(ok: boolean) {
      const now = performance.now();
      if (!ok && outageStarted.current === null) {
        outageStarted.current = now;
        setRecovery(previous => ({ ...previous, outages: previous.outages + 1 }));
      } else if (ok && outageStarted.current !== null) {
        const elapsed = now - outageStarted.current;
        outageStarted.current = null;
        setRecovery(previous => ({ ...previous, recoveries: previous.recoveries + 1, lastMs: elapsed }));
      }
    }

    function reset() {
      clearTimeout(timer);
      active?.abort();
      const detected = connection?.type;
      setType(detected === 'wifi' || detected === 'cellular' || detected === 'ethernet' ? detected : 'unknown');
      setOnline(navigator.onLine);
      if (!navigator.onLine) recordReachability(false);
      setSamples([]);
      if (!document.hidden && navigator.onLine) void probe();
    }

    reset();
    window.addEventListener('online', reset);
    window.addEventListener('offline', reset);
    connection?.addEventListener('change', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      disposed = true;
      clearTimeout(timer);
      active?.abort();
      window.removeEventListener('online', reset);
      window.removeEventListener('offline', reset);
      connection?.removeEventListener('change', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [retry]);

  const probe = summarizeProbes(samples, type);
  return <div className="card">
    <h2>Connectivity diagnostics</h2>
    <div className="value">{probe.reachable ? 'NetBridge reachable' : samples.length || online === false ? 'NetBridge reachability unverified' : 'Checking connectivity'}</div>
    <p>Browser {online === null ? 'status pending' : online ? 'online' : 'offline'} · {type}</p>
    <p>Quality {probe.quality} · Mode {probe.mode}</p>
    <p>HTTP round-trip {probe.latency === null ? 'unavailable' : Math.round(probe.latency) + ' ms'} · Request failures {probe.requestFailureRatio === null ? 'unavailable' : Math.round(probe.requestFailureRatio * 100) + '%'}</p>
    <section aria-label="Recovery diagnostics">
      <h3>Connectivity recovery</h3>
      <p>Observed interruptions {recovery.outages} · Confirmed recoveries {recovery.recoveries}</p>
      <p>Last observed recovery interval {recovery.lastMs === null ? 'not measured' : (recovery.lastMs / 1000).toFixed(1) + ' seconds'}</p>
      <button type="button" onClick={() => setRetry(value => value + 1)}>Check connection now</button>
      <p className="small">Session-only counters. Recovery requires a successful NetBridge probe; browser online status alone is insufficient. Timing includes retry delays and time spent away from this page. No call session is resumed by this diagnostic.</p>
    </section>
    <p className="small">This probe measures access to NetBridge and includes server processing time. It cannot measure packet loss or control Wi-Fi and mobile connections.</p>
  </div>;
}
