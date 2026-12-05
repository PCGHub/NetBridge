'use client';

import { useEffect, useState } from 'react';
import { summarizeProbes, type ConnectionType, type ProbeSample } from '@netbridge/core';

export function DiagnosticsPanel() {
  const [samples, setSamples] = useState<ProbeSample[]>([]);
  const [type, setType] = useState<ConnectionType>('unknown');
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let active: AbortController | undefined;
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
      if (current.signal.aborted) return;
      setSamples(previous => [...previous, { ok, ms: performance.now() - started }].slice(-5));
      timer = setTimeout(probe, ok ? 30000 : 10000);
    }

    function reset() {
      clearTimeout(timer);
      active?.abort();
      const detected = connection?.type;
      setType(detected === 'wifi' || detected === 'cellular' || detected === 'ethernet' ? detected : 'unknown');
      setOnline(navigator.onLine);
      setSamples([]);
      if (!document.hidden && navigator.onLine) void probe();
    }

    reset();
    window.addEventListener('online', reset);
    window.addEventListener('offline', reset);
    connection?.addEventListener('change', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      clearTimeout(timer);
      active?.abort();
      window.removeEventListener('online', reset);
      window.removeEventListener('offline', reset);
      connection?.removeEventListener('change', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, []);

  const probe = summarizeProbes(samples, type);
  return <div className="card">
    <h2>Connectivity diagnostics</h2>
    <div className="value">{probe.reachable ? 'NetBridge reachable' : samples.length || online === false ? 'NetBridge reachability unverified' : 'Checking connectivity'}</div>
    <p>Browser {online === null ? 'status pending' : online ? 'online' : 'offline'} · {type}</p>
    <p>Quality {probe.quality} · Mode {probe.mode}</p>
    <p>HTTP round-trip {probe.latency === null ? 'unavailable' : Math.round(probe.latency) + ' ms'} · Request failures {probe.requestFailureRatio === null ? 'unavailable' : Math.round(probe.requestFailureRatio * 100) + '%'}</p>
    <p className="small">This probe measures access to NetBridge and includes server processing time. It cannot measure packet loss or control Wi-Fi and mobile connections.</p>
  </div>;
}
