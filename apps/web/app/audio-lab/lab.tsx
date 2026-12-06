'use client';

import { useEffect, useRef, useState } from 'react';
import { opusDescription, sampleAudio, targetBitrate, type Sample } from './audio-engine';
import { recordAudioLab } from './actions';

function display(value: number | null | undefined, unit: string) {
  return value == null ? 'Unavailable' : Math.round(value * 10) / 10 + ' ' + unit;
}

type LabSession = {
  id: string;
  sender: RTCPeerConnection;
  receiver: RTCPeerConnection;
  stream: MediaStream;
  stop: () => void;
  restart: () => void;
};

export function AudioLab() {
  const session = useRef<LabSession | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const mounted = useRef(true);
  const [status, setStatus] = useState('Idle');
  const [running, setRunning] = useState(false);
  const [sample, setSample] = useState<Sample | null>(null);
  const [bitrate, setBitrate] = useState(16);
  const [usage, setUsage] = useState('');
  const [bytes, setBytes] = useState<number | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      session.current?.stop();
    };
  }, []);

  async function start() {
    setRunning(true);
    setStatus('Requesting microphone');
    setSample(null);
    setUsage('');
    setBytes(null);
    setBitrate(16);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false });
      if (!mounted.current) { stream.getTracks().forEach(track => track.stop()); return; }
      const sender = new RTCPeerConnection({ iceServers: [] });
      const receiver = new RTCPeerConnection({ iceServers: [] });
      const source = stream;
      const id = crypto.randomUUID();
      const started = performance.now();
      const outbound = sender.addTrack(source.getAudioTracks()[0], source);
      let interval: ReturnType<typeof setInterval>;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let attempts = 0;
      let negotiating = false;
      let measuring = false;
      let currentBitrate = 16;
      let goodSamples = 0;
      let previous: Awaited<ReturnType<typeof sampleAudio>>['counters'];
      let lastTransport: { id?: string; bytes: number } | undefined;
      let totalBytes = 0;
      let observedBytes = false;
      const offerCandidates: RTCIceCandidate[] = [];
      const answerCandidates: RTCIceCandidate[] = [];
      function forward(peer: RTCPeerConnection, queue: RTCIceCandidate[], candidate: RTCIceCandidate | null) {
        if (!candidate || !session.current) return;
        if (!peer.remoteDescription || negotiating) queue.push(candidate);
        else void peer.addIceCandidate(candidate).catch(() => {});
      }
      sender.onicecandidate = event => forward(receiver, offerCandidates, event.candidate);
      receiver.onicecandidate = event => forward(sender, answerCandidates, event.candidate);
      receiver.ontrack = event => {
        if (audio.current) audio.current.srcObject = event.streams[0] ?? new MediaStream([event.track]);
      };

      async function setTarget(kbps: number) {
        const parameters = outbound.getParameters();
        if (!parameters.encodings.length) return;
        parameters.encodings[0].maxBitrate = kbps * 1000;
        await outbound.setParameters(parameters);
        currentBitrate = kbps;
        setBitrate(kbps);
      }

      async function negotiate(restart = false) {
        if (negotiating || session.current?.id !== id) return;
        negotiating = true;
        try {
          const offer = opusDescription(await sender.createOffer({ iceRestart: restart }));
          await sender.setLocalDescription(offer);
          await receiver.setRemoteDescription(offer);
          const answer = opusDescription(await receiver.createAnswer());
          await receiver.setLocalDescription(answer);
          await sender.setRemoteDescription(answer);
          await setTarget(currentBitrate);
          while (offerCandidates.length || answerCandidates.length) {
            for (const candidate of offerCandidates.splice(0)) await receiver.addIceCandidate(candidate);
            for (const candidate of answerCandidates.splice(0)) await sender.addIceCandidate(candidate);
          }
        } finally {
          negotiating = false;
        }
      }

      function stop() {
        if (session.current?.id !== id) return;
        session.current = null;
        clearInterval(interval);
        clearTimeout(retry);
        sender.close();
        receiver.close();
        source.getTracks().forEach(track => track.stop());
        if (audio.current) audio.current.srcObject = null;
        if (!mounted.current) return;
        setRunning(false);
        setStatus('Stopped');
        const duration = Math.min(1800000, Math.round(performance.now() - started));
        if (observedBytes && duration > 0) {
          void recordAudioLab(id, duration, totalBytes).then(saved => {
            setUsage(saved ? 'Lab usage saved.' : 'Lab usage could not be saved.');
          }, () => setUsage('Lab usage could not be saved.'));
        }
      }

      function restart() {
        clearTimeout(retry);
        if (session.current?.id !== id || negotiating) return;
        if (attempts >= 3) {
          stop();
          setStatus('Connection recovery exhausted');
          return;
        }
        attempts++;
        setStatus('Reconnecting');
        void negotiate(true).catch(() => {}).finally(() => {
          if (session.current?.id !== id) return;
          if (sender.connectionState === 'connected') setStatus('Connected locally');
          else retry = setTimeout(restart, 2000 * attempts);
        });
      }
      session.current = { id, sender, receiver, stream: source, stop, restart };
      sender.onconnectionstatechange = () => {
        if (session.current?.id !== id) return;
        if (sender.connectionState === 'connected') {
          clearTimeout(retry);
          attempts = 0;
          setStatus('Connected locally');
        } else if (['failed', 'disconnected'].includes(sender.connectionState)) {
          clearTimeout(retry);
          retry = setTimeout(restart, 1500);
        }
      };
      setStatus('Connecting locally');
      await negotiate();
      if (session.current?.id !== id) return;
      if (sender.connectionState !== 'connected') {
        clearTimeout(retry);
        retry = setTimeout(restart, 4000);
      }
      interval = setInterval(async () => {
        if (session.current?.id !== id || measuring) return;
        if (performance.now() - started >= 1800000) { stop(); return; }
        measuring = true;
        try {
          const result = await sampleAudio(sender, receiver, previous);
          if (session.current?.id !== id) return;
          previous = result.counters;
          setSample(result.sample);
          if (result.sample.bytes !== null) {
            observedBytes = true;
            totalBytes += lastTransport?.id === result.transportId && lastTransport && lastTransport.bytes <= result.sample.bytes
              ? result.sample.bytes - lastTransport.bytes : result.sample.bytes;
            lastTransport = { id: result.transportId, bytes: result.sample.bytes };
            setBytes(totalBytes);
          }
          const target = targetBitrate(result.sample);
          goodSamples = target > currentBitrate ? goodSamples + 1 : 0;
          if (!negotiating && (target < currentBitrate || goodSamples >= 3)) {
            await setTarget(target);
            goodSamples = 0;
          }
        } catch {
          // Stats and bitrate settings may be unavailable during negotiation.
        } finally {
          measuring = false;
        }
      }, 1000);
    } catch (error) {
      if (session.current) session.current.stop();
      else stream?.getTracks().forEach(track => track.stop());
      if (mounted.current) {
        setRunning(false);
        setStatus('Microphone or WebRTC unavailable' + (error instanceof Error ? ' (' + error.name + ')' : ''));
      }
    }
  }

  return <section className="card">
    <h2>Local WebRTC loopback</h2>
    <p>The microphone connects to a second peer in this browser. Audio starts muted to prevent feedback.</p>
    <button disabled={running} onClick={() => void start()}>Start microphone lab</button>
    <button disabled={!running} onClick={() => session.current?.stop()}>Stop</button>
    <button disabled={status !== 'Connected locally'} onClick={() => session.current?.restart()}>Restart local connection</button>
    <audio ref={audio} controls muted autoPlay />
    <p role="status">{status}</p>
    <dl>
      <dt>Target Opus bitrate</dt><dd>{bitrate} kb/s</dd>
      <dt>Measured audio payload rate</dt><dd>{display(sample?.payloadKbps, 'kb/s')}</dd>
      <dt>ICE outgoing capacity estimate</dt><dd>{display(sample?.sendCapacityKbps, 'kb/s')}</dd>
      <dt>Packet loss</dt><dd>{display(sample?.lossPercent, '%')}</dd>
      <dt>Jitter</dt><dd>{display(sample?.jitterMs, 'ms')}</dd>
      <dt>ICE round-trip time</dt><dd>{display(sample?.rttMs, 'ms')}</dd>
      <dt>WebRTC transport bytes</dt><dd>{display(bytes, 'bytes')}</dd>
    </dl>
    <p>Opus mono, DTX and FEC are requested in SDP. The browser and codec control their use. Transport counters cover one peer and are separate from carrier charges.</p>
    {usage && <p role="status">{usage}</p>}
  </section>;
}
