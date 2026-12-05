'use client';

import { useEffect, useRef, useState } from 'react';
import type { Room, Track } from 'livekit-client';
import { callAction } from '../calls/actions';
import { recordAudioLab, requestAudioRoom } from './actions';
import { sampleReports, targetBitrate, transportByteCounters } from './audio-engine';

export function LiveKitRoom({ callId }: { callId: string }) {
  const active = useRef<Room | null>(null);
  const playback = useRef<HTMLDivElement>(null);
  const usage = useRef<{ id: string; started: number; bytes: number; observed: boolean } | null>(null);
  const [transportBytes, setTransportBytes] = useState<number | null>(null);
  const [usageStatus, setUsageStatus] = useState('');
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const mounted = useRef(true);
  const [status, setStatus] = useState('Disconnected');
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof sampleReports>>['sample']>();
  const [bitrate, setBitrate] = useState(16);

  function disconnect() {
    clearInterval(timer.current);
    const room = active.current;
    active.current = null;
    playback.current?.replaceChildren();
    if (room) void room.disconnect();
    const measured = usage.current;
    usage.current = null;
    if (measured?.observed && mounted.current) {
      const duration = Math.min(1800000, Math.round(performance.now() - measured.started));
      if (duration > 0) void recordAudioLab(measured.id, duration, measured.bytes).then(
        saved => setUsageStatus(saved ? 'Room usage saved.' : 'Room usage could not be saved.'),
        () => setUsageStatus('Room usage could not be saved.'),
      );
    }
  }

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; disconnect(); };
  }, []);

  async function join() {
    setBusy(true);
    setStatus('Requesting room access');
    setTransportBytes(null);
    setUsageStatus('');
    let room: Room | undefined;
    try {
      const access = await requestAudioRoom(callId);
      if (!access) throw new Error('Room admission unavailable');
      const sdk = await import('livekit-client');
      if (!mounted.current) return;
      room = new sdk.Room({
        reconnectPolicy: { nextRetryDelayInMs: ({ retryCount }) => [0, 1000, 3000][retryCount] ?? null },
        publishDefaults: { audioPreset: { maxBitrate: 16000 }, dtx: true, red: true, forceStereo: false },
      });
      const joined = room;
      let remote: Track | undefined;
      room.on(sdk.RoomEvent.TrackSubscribed, track => {
        if (track.kind === sdk.Track.Kind.Audio && active.current === joined) {
          remote = track;
          if (playback.current) playback.current.replaceChildren(track.attach());
        }
      });
      room.on(sdk.RoomEvent.TrackUnsubscribed, track => {
        track.detach();
        if (remote === track) remote = undefined;
      });
      room.on(sdk.RoomEvent.Reconnecting, () => {
        if (active.current === joined) setStatus('Reconnecting to LiveKit');
      });
      room.on(sdk.RoomEvent.Reconnected, () => {
        if (active.current === joined) setStatus('Connected to LiveKit');
      });
      room.on(sdk.RoomEvent.Disconnected, () => {
        if (active.current === joined) {
          disconnect();
          setBusy(false);
          setStatus('Disconnected');
        }
      });
      active.current = room;
      await room.connect(access.endpoint, access.token);
      if (active.current !== joined) return;
      const publication = await room.localParticipant.setMicrophoneEnabled(true, { channelCount: 1 });
      if (active.current !== joined) {
        publication?.track?.stop();
        return;
      }
      const microphone = publication?.audioTrack;
      const measured = { id: crypto.randomUUID(), started: performance.now(), bytes: 0, observed: false };
      usage.current = measured;
      const lastCounters = new Map<string, number>();
      let previous: ReturnType<typeof sampleReports>['counters'];
      let currentTarget = 16;
      let goodSamples = 0;
      let measuring = false;
      let lastAdmissionCheck = Date.now();
      setStatus('Connected to LiveKit');
      setBitrate(currentTarget);
      timer.current = setInterval(async () => {
        if (active.current !== joined || measuring) return;
        measuring = true;
        try {
          if (performance.now() - measured.started >= 1800000) {
            disconnect();
            setBusy(false);
            setStatus('Room time limit reached');
            return;
          }
          if (Date.now() - lastAdmissionCheck >= 15000) {
            lastAdmissionCheck = Date.now();
            const result = await callAction('presence');
            if (active.current !== joined) return;
            if (result.status === 'UNAUTHORIZED' || (result.data && !result.data.calls.some(
              (call: { id: string; state: string }) => call.id === callId && call.state === 'accepted',
            ))) {
              disconnect();
              setBusy(false);
              setStatus('Invitation ended');
              return;
            }
          }
          const [sending, receiving] = await Promise.all([microphone?.getRTCStatsReport(), remote?.getRTCStatsReport()]);
          const result = sampleReports(sending, receiving, previous);
          if (active.current !== joined) return;
          previous = result.counters;
          setStats(result.sample);
          for (const [id, bytes] of transportByteCounters(sending, receiving)) {
            const before = lastCounters.get(id) ?? 0;
            measured.bytes += bytes >= before ? bytes - before : bytes;
            lastCounters.set(id, bytes);
            measured.observed = true;
          }
          if (measured.observed) setTransportBytes(measured.bytes);
          const target = targetBitrate(result.sample);
          const sender = microphone?.sender;
          goodSamples = target > currentTarget ? goodSamples + 1 : 0;
          if (sender && (target < currentTarget || goodSamples >= 3)) {
            const parameters = sender.getParameters();
            if (!parameters.encodings.length) return;
            parameters.encodings[0].maxBitrate = target * 1000;
            await sender.setParameters(parameters);
            currentTarget = target;
            goodSamples = 0;
            setBitrate(target);
          }
        } catch {
          // SDK negotiation can temporarily remove track statistics or encodings.
        } finally {
          measuring = false;
        }
      }, 1000);
    } catch {
      if (room === active.current) disconnect();
      if (mounted.current) {
        setBusy(false);
        setStatus('Room admission, signaling, or microphone unavailable');
      }
    }
  }

  return <section className="card">
    <h2>Independent LiveKit audio room</h2>
    <p>Join uses your microphone and an accepted NetBridge invitation. Use headphones for testing.</p>
    <button disabled={busy} onClick={() => void join()}>Join audio room</button>
    <button disabled={!busy} onClick={() => { disconnect(); setBusy(false); setStatus('Disconnected'); }}>Leave room</button>
    <div ref={playback} />
    <p role="status">{status}</p>
    <p>Target bitrate {bitrate} kb/s</p>
    <p>Room transport bytes {transportBytes ?? 'Unavailable'}</p>
    {usageStatus && <p role="status">{usageStatus}</p>}
    <p>Loss {stats?.lossPercent?.toFixed(1) ?? 'Unavailable'} · Jitter {stats?.jitterMs?.toFixed(1) ?? 'Unavailable'} ms · RTT {stats?.rttMs?.toFixed(1) ?? 'Unavailable'} ms</p>
  </section>;
}
