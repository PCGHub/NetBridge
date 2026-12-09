'use client';

import { useEffect, useRef, useState } from 'react';
import type { LocalAudioTrack, Room, Track } from 'livekit-client';
import { checkAudioRoom, recordAudioLab, requestAudioRoom } from './actions';
import { audioRecoveryDelays, audioRtpCounts, bidirectionalAudioAdvanced, rtpPayloadBytes, sampleReports, targetBitrate, transportByteCounters } from './audio-engine';

type Session = { stop: (message: string, save?: boolean) => void };

export function LiveKitRoom({ callId }: { callId: string }) {
  const active = useRef<Session | null>(null);
  const teardown = useRef(Promise.resolve());
  const playback = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState('Disconnected');
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<ReturnType<typeof sampleReports>['sample']>();
  const [bitrate, setBitrate] = useState(16);
  const [transportBytes, setTransportBytes] = useState<number | null>(null);
  const [receiverStats, setReceiverStats] = useState<ReturnType<typeof sampleReports>['receiver']>();
  const [mediaTimings, setMediaTimings] = useState<Record<string, number>>();
  const [byteDetail, setByteDetail] = useState<{ upload: number; download: number; rtpUpload: number | null; rtpDownload: number | null }>();
  const [usageStatus, setUsageStatus] = useState('');
  const [recovery, setRecovery] = useState<{ count: number; ms: number; stages: Record<string, number> } | null>(null);

  useEffect(() => () => active.current?.stop('Disconnected', false), [callId]);

  function join() {
    if (active.current) return;
    setBusy(true);
    setTransportBytes(null);
    setByteDetail(undefined);
    setMediaTimings(undefined);
    setReceiverStats(undefined);
    setUsageStatus('');
    setStats(undefined);
    setRecovery(null);

    const sessionId = crypto.randomUUID();
    const started = performance.now();
    let upload = 0;
    let download = 0;
    let bytes = 0;
    let initialMedia = false;
    let initialTimings: Record<string, number> | undefined;
    let observed = false;
    let joinedOnce = false;
    let room: Room | null = null;
    let remote: Track | undefined;
    let microphone: LocalAudioTrack | undefined;
    let connecting = false;
    let admitted = false;
    let recovering = false;
    let restoredAt: number | undefined;
    let recoveryCount = 0;
    let recoveryStages: Record<string, number> = {};
    let playbackStart: number | undefined;
    function markRecovery(stage: string) {
      if (recovering && restoredAt !== undefined && recoveryStages[stage] === undefined) {
        recoveryStages[stage] = Math.round(performance.now() - restoredAt);
      }
    }
    let attempts = 0;
    let generation = 0;
    let interruption = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    let lastAdmissionCheck = 0;
    let admissionRetrySince: number | undefined;
    let nextAdmissionRetry = 0;
    let lastMetrics = 0;
    let counts: ReturnType<typeof audioRtpCounts> | undefined;
    let previous: ReturnType<typeof sampleReports>['counters'];
    let currentTarget = 12;
    let goodSamples = 0;
    let measuring = false;
    const lastCounters = new Map<string, { upload: number; download: number }>();

    const session: Session = { stop };
    active.current = session;
    const live = () => active.current === session;

    function silence() {
      admitted = false;
      if (microphone) microphone.mediaStreamTrack.enabled = false;
      const element = playback.current?.querySelector('audio');
      if (element) element.muted = true;
    }

    function dropRoom() {
      generation++;
      silence();
      remote?.detach();
      remote = undefined;
      microphone = undefined;
      playback.current?.replaceChildren();
      const previousRoom = room;
      room = null;
      counts = undefined;
      previous = undefined;
      admissionRetrySince = undefined;
      lastCounters.clear();
      if (previousRoom) {
        previousRoom.removeAllListeners();
        teardown.current = teardown.current.then(() => previousRoom.disconnect()).catch(() => {});
      }
    }

    function stop(message: string, save = true) {
      if (!live()) return;
      active.current = null;
      clearTimeout(retry);
      clearTimeout(expiry);
      clearInterval(timer);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
      dropRoom();
      if (!save) return;
      setBusy(false);
      setStatus(message);
      const elapsed = Math.min(1800000, Math.round(performance.now() - started));
      if (observed && elapsed > 0) void recordAudioLab(sessionId, elapsed, bytes).then(
        saved => { if (!active.current) setUsageStatus(saved ? 'Room usage saved.' : 'Room usage could not be saved.'); },
        () => { if (!active.current) setUsageStatus('Room usage could not be saved.'); },
      );
    }

    function setExpiry(expiresAt: number) {
      clearTimeout(expiry);
      expiry = setTimeout(() => stop('Invitation ended'), Math.max(0, expiresAt - Date.now()));
    }

    function beginRecovery() {
      interruption++;
      if (!recovering) { recovering = true; restoredAt = undefined; }
      counts = undefined;
      previous = undefined;
      goodSamples = 0;
      silence();
    }

    function offline() {
      if (!live()) return;
      clearTimeout(retry);
      beginRecovery();
      restoredAt = undefined;
      recoveryStages = {};
      playbackStart = undefined;
      dropRoom();
      setStatus('Waiting for connectivity');
    }

    function online() {
      if (!live() || !recovering) return;
      restoredAt = performance.now();
      recoveryStages.onlineAt = restoredAt;
      schedule();
    }

    function schedule() {
      if (!live() || connecting || room || !navigator.onLine) return;
      clearTimeout(retry);
      const delay = audioRecoveryDelays[attempts];
      if (delay === undefined) { stop('Connection recovery exhausted'); return; }
      retry = setTimeout(() => void connect(), delay);
      setStatus('Reconnecting to LiveKit');
    }

    async function verifyRoom(candidate: Room, attempt: number) {
      const result = await checkAudioRoom(callId).catch(() => ({ status: 'unavailable' as const }));
      if (!live() || room !== candidate || attempt !== generation) return false;
      if (result.status === 'ended') stop('Invitation ended');
      else if (result.status === 'accepted') {
        lastAdmissionCheck = Date.now();
        admissionRetrySince = undefined;
        setExpiry(result.expiresAt);
        return true;
      }
      return false;
    }

    function enableAudio() {
      admitted = true;
      if (microphone) microphone.mediaStreamTrack.enabled = true;
      const element = playback.current?.querySelector('audio');
      if (element) {
        element.muted = false;
        if (recovering) playbackStart ??= element.currentTime;
      }
    }

    async function connect() {
      if (!live() || connecting || room || !navigator.onLine) return;
      connecting = true;
      const attempt = ++generation;
      markRecovery('connectStarted');
      attempts++;
      let candidate: Room | undefined;
      let unpublishedMic: LocalAudioTrack | undefined;
      try {
        const admissionStarted = performance.now();
        const [access, sdk] = await Promise.all([requestAudioRoom(callId), import('livekit-client'), teardown.current]);
        const admissionMs = Math.round(performance.now() - admissionStarted);
        if (!live() || attempt !== generation) return;
        if (access.status === 'ended') {
          stop(joinedOnce ? 'Invitation ended' : 'Room admission, signaling, or microphone unavailable');
          return;
        }
        if (access.status !== 'accepted') throw new Error('Admission unavailable');
        if (recovering) restoredAt ??= performance.now();
        markRecovery('admittedByServer');
        if (recovering) Object.assign(recoveryStages, access.timings);
        setExpiry(access.expiresAt);
        currentTarget = recovering ? 10 : 12;
        setBitrate(currentTarget);
        candidate = new sdk.Room({
          reconnectPolicy: { nextRetryDelayInMs: ({ retryCount }) => audioRecoveryDelays[retryCount] ?? null },
          publishDefaults: { audioPreset: { maxBitrate: currentTarget * 1000 }, dtx: true, red: recovering, forceStereo: false },
        });
        const joined = candidate;
        const current = () => live() && room === joined && generation === attempt;
        room = joined;
        joined.on(sdk.RoomEvent.SignalConnected, () => { if (current()) markRecovery('signalConnected'); });
        joined.on(sdk.RoomEvent.TrackSubscribed, track => {
          if (!current() || track.kind !== sdk.Track.Kind.Audio || remote === track) return;
          remote?.detach();
          remote = track;
          const element = track.attach() as HTMLAudioElement;
          element.muted = !admitted;
          playback.current?.replaceChildren(element);
          markRecovery('remoteSubscribed');
          if (admitted && recovering) playbackStart = element.currentTime;
        });
        joined.on(sdk.RoomEvent.TrackUnsubscribed, track => {
          track.detach();
          if (remote === track) { remote = undefined; playback.current?.replaceChildren(); }
        });
        function reconnecting() {
          if (!current()) return;
          beginRecovery();
          setStatus('Reconnecting to LiveKit');
        }
        joined.on(sdk.RoomEvent.Reconnecting, reconnecting);
        joined.on(sdk.RoomEvent.SignalReconnecting, reconnecting);
        joined.on(sdk.RoomEvent.Reconnected, () => {
          if (!current()) return;
          if (recovering) restoredAt ??= performance.now();
          const observedInterruption = interruption;
          void verifyRoom(joined, attempt).then(allowed => {
            if (!current() || interruption !== observedInterruption) return;
            if (allowed && joined.state === sdk.ConnectionState.Connected) {
              enableAudio();
              setStatus('Verifying recovered audio');
            }
            else { dropRoom(); schedule(); }
          });
        });
        joined.on(sdk.RoomEvent.Disconnected, reason => {
          if (!current()) return;
          if (reason === sdk.DisconnectReason.DUPLICATE_IDENTITY || reason === sdk.DisconnectReason.PARTICIPANT_REMOVED
            || reason === sdk.DisconnectReason.ROOM_DELETED) {
            stop('Invitation ended');
            return;
          }
          beginRecovery();
          dropRoom();
          schedule();
        });
        markRecovery('signalStarted');
        const signalingStarted = performance.now();
        // Use the verified grant to negotiate the silent publication while
        // the SDK establishes transport. Audio remains gated on both results.
        let microphoneMs = 0;
        const capture = sdk.createLocalAudioTrack({ channelCount: 1 }).then(track => {
          if (!current()) {
            track.stop();
            return undefined;
          }
          track.mediaStreamTrack.enabled = false;
          unpublishedMic = track;
          markRecovery('microphoneCaptured');
          microphoneMs = Math.round(performance.now() - signalingStarted);
          return track;
        }).catch(() => undefined);
        const publicationReady = capture.then(async track => {
          if (!current() || !track) return undefined;
          const publication = await joined.localParticipant.publishTrack(track, { source: sdk.Track.Source.Microphone });
          if (current()) markRecovery('microphonePublished');
          return publication;
        });
        const transportReady = joined.connect(access.endpoint, access.token, { maxRetries: 0 }).then(() => {
          if (current()) markRecovery('iceConnected');
          return Math.round(performance.now() - signalingStarted);
        });
        const [signalingMs, publication] = await Promise.all([transportReady, publicationReady]);
        if (!current()) return;
        if (!publication) throw new Error('Microphone unavailable');
        microphone = publication.audioTrack;
        if (!microphone) throw new Error('Microphone unavailable');
        unpublishedMic = undefined;
        if (!recovering) initialTimings = { ...access.timings, admissionMs, signalingMs,
          microphoneMs };
        lastAdmissionCheck = Date.now();
        joinedOnce = true;
        enableAudio();
        setStatus(recovering ? 'Verifying recovered audio' : 'Connected to LiveKit');
        if (!recovering) attempts = 0;
      } catch {
        if (!live() || attempt !== generation) return;
        if (candidate && room === candidate) dropRoom();
        if (!recovering) stop('Room admission, signaling, or microphone unavailable');
      } finally {
        unpublishedMic?.stop();
        connecting = false;
        if (live() && recovering && !room) schedule();
      }
    }

    const timer = setInterval(async () => {
      if (!live() || !room || (!admitted && admissionRetrySince === undefined) || measuring) return;
      if (initialMedia && !recovering && performance.now() - lastMetrics < 1000 &&
        Date.now() - lastAdmissionCheck < 5000) return;
      measuring = true;
      const sampledRoom = room;
      const attempt = generation;
      const observedInterruption = interruption;
      try {
        if (admissionRetrySince !== undefined && Date.now() < nextAdmissionRetry) return;
        if (Date.now() - lastAdmissionCheck >= 5000 || admissionRetrySince !== undefined) {
          if (!await verifyRoom(sampledRoom, attempt)) {
            if (!live() || room !== sampledRoom || interruption !== observedInterruption) return;
            // Fail closed on media, while preserving the SFU terminal-event
            // subscription during a short outage of the admission endpoint.
            silence();
            admissionRetrySince ??= Date.now();
            nextAdmissionRetry = Date.now() + 750;
            if (Date.now() - admissionRetrySince >= 5000) {
              beginRecovery();
              dropRoom();
              schedule();
            }
            return;
          }
          if (!live() || room !== sampledRoom || interruption !== observedInterruption) return;
          if (sampledRoom.state !== 'connected') return;
          enableAudio();
        }
        const [sending, receiving] = await Promise.all([microphone?.getRTCStatsReport(), remote?.getRTCStatsReport()]);
        if (!live() || room !== sampledRoom || !admitted || interruption !== observedInterruption) return;

        const audio = playback.current?.querySelector('audio');
        if (audio && playbackStart !== undefined && audio.currentTime > playbackStart && !audio.paused && !audio.muted) {
          markRecovery('playbackAdvanced');
        }
        const current = audioRtpCounts(sending, receiving);
        if (!initialMedia && initialTimings && counts && bidirectionalAudioAdvanced(counts, current)) {
          initialMedia = true;
          setMediaTimings({ ...initialTimings, joinToRtpMs: Math.round(performance.now() - started) });
        }
        if (recovering && counts && restoredAt !== undefined && bidirectionalAudioAdvanced(counts, current)) {
          setRecovery({ count: ++recoveryCount, ms: Math.round(performance.now() - restoredAt), stages: { ...recoveryStages } });
          recoveryStages = {};
          playbackStart = undefined;
          recovering = false;
          restoredAt = undefined;
          attempts = 0;
          setStatus('Connected to LiveKit');
        }
        counts = current;

        const at = performance.now();
        if (at - lastMetrics < 1000) return;
        lastMetrics = at;
        const result = sampleReports(sending, receiving, previous);
        previous = result.counters;
        setStats(result.sample);
        setReceiverStats(result.receiver);
        for (const [id, amount] of transportByteCounters(sending, receiving)) {
          const before = lastCounters.get(id);
          upload += amount.upload >= (before?.upload ?? 0) ? amount.upload - (before?.upload ?? 0) : amount.upload;
          download += amount.download >= (before?.download ?? 0) ? amount.download - (before?.download ?? 0) : amount.download;
          bytes = upload + download;
          lastCounters.set(id, amount);
          observed = true;
        }
        if (observed) {
          const payload = rtpPayloadBytes(sending, receiving);
          setTransportBytes(bytes);
          setByteDetail({ upload, download, rtpUpload: payload.upload, rtpDownload: payload.download });
        }
        const target = Math.min(recovering ? 10 : 12, targetBitrate(result.sample));
        const sender = microphone?.sender;
        goodSamples = target > currentTarget ? goodSamples + 1 : 0;
        if (sender && (target < currentTarget || goodSamples >= 3)) {
          const parameters = sender.getParameters();
          if (!parameters.encodings.length) return;
          parameters.encodings[0].maxBitrate = target * 1000;
          await sender.setParameters(parameters);
          if (!live() || room !== sampledRoom || !admitted || interruption !== observedInterruption) return;
          currentTarget = target;
          goodSamples = 0;
          setBitrate(target);
        }
      } catch {
        // Browser stats are temporarily unavailable during transport changes.
      } finally {
        measuring = false;
      }
    }, 250);

    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    setStatus('Requesting room access');
    if (navigator.onLine) void connect();
    else offline();
  }

  return <section className="card">
    <h2>Independent LiveKit audio room</h2>
    <p>Join uses your microphone and an accepted NetBridge invitation. Use headphones for testing.</p>
    <button disabled={busy || status === 'Invitation ended'} onClick={join}>Join audio room</button>
    <button disabled={!busy} onClick={() => active.current?.stop('Disconnected')}>Leave room</button>
    <div ref={playback} />
    <p role="status">{status}</p>
    <p>Target bitrate {bitrate} kb/s · RTP payload {stats?.payloadKbps?.toFixed(1) ?? 'Unavailable'} kb/s</p>
    <p data-byte-detail={byteDetail && JSON.stringify(byteDetail)}>Room transport bytes {transportBytes ?? 'Unavailable'}</p>
    {mediaTimings && <p data-media-timings={JSON.stringify(mediaTimings)}>Two-way media connected in {mediaTimings.joinToRtpMs} ms</p>}
    {recovery && <p data-recovery-stages={JSON.stringify(recovery.stages)}>Audio recovery {recovery.count}: {recovery.ms} ms</p>}
    {usageStatus && <p role="status">{usageStatus}</p>}
    <p data-audio-receiver={receiverStats && JSON.stringify(receiverStats)}>Loss {stats?.lossPercent?.toFixed(1) ?? 'Unavailable'} · Jitter {stats?.jitterMs?.toFixed(1) ?? 'Unavailable'} ms · RTT {stats?.rttMs?.toFixed(1) ?? 'Unavailable'} ms</p>
  </section>;
}
