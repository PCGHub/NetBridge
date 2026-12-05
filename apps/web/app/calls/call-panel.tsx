'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { callAction } from './actions';

interface CallState {
  address: string;
  calls: { id: string; outgoing: boolean; recipient_reachable: boolean; allocation_state: string | null; state: string }[];
}

export function CallPanel({ initial }: { initial: CallState }) {
  const [state, setState] = useState(initial);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef<{ recipient: string; key: string } | null>(null);
  const revision = useRef(0);

  useEffect(() => {
    let active = true;
    let running = false;
    async function refresh() {
      if (document.hidden || !navigator.onLine || running) return;
      running = true;
      const started = revision.current;
      try {
        const result = await callAction('presence');
        if (active && started === revision.current && result.data) setState(result.data);
      } catch {
        // A failed heartbeat leaves the last server observation to expire.
      } finally {
        running = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  async function change(action: string, target: string, key?: string) {
    revision.current++;
    setBusy(true);
    try {
      const result = await callAction(action, target, key);
      revision.current++;
      if (result.data) setState(result.data);
      if (action === 'invite' && result.status !== 'UNAVAILABLE') request.current = null;
      const messages: Record<string, string> = {
        OK: 'Call state updated.', DENIED: 'The call could not be updated for this account.',
        EXPIRED: 'The invitation expired.', ALREADY_RINGING: 'An invitation is already ringing.',
        RATE_LIMIT: 'Too many invitations. Try again in a minute.', PAUSED: 'Call activation is paused by an administrator.',
      };
      setMessage(messages[result.status] || 'Call service unavailable. Try again.');
    } catch {
      setMessage('Call service unavailable. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <p>Your call address <code>{state.address}</code>. Share it with a test participant.</p>
    <form className="card" onSubmit={event => {
      event.preventDefault();
      const recipient = String(new FormData(event.currentTarget).get('recipient') || '').trim();
      if (request.current?.recipient !== recipient) request.current = { recipient, key: crypto.randomUUID() };
      void change('invite', recipient, request.current.key);
    }}>
      <h2>Mock VoiceBridge call client</h2>
      <label>Recipient call address <input name="recipient" required maxLength={36} /></label>
      <button disabled={busy}>Send simulated invitation</button>
    </form>
    {message && <p role="status">{message}</p>}
    <h2>Recent invitations</h2>
    <ul>{state.calls.map(call => <li key={call.id}>
      {call.outgoing ? 'Outgoing' : 'Incoming'} · {call.state} · {call.recipient_reachable ? 'Recipient active' : 'Recipient reachability unverified'}
      {call.allocation_state && ' · Simulated allocation ' + call.allocation_state}
      {call.state === 'ringing' && !call.outgoing && <button disabled={busy} onClick={() => void change('accept', call.id)}>Accept</button>}
      {call.state === 'accepted' && <Link href={'/audio-lab?call=' + call.id}>Open audio lab</Link>}
      {['ringing', 'accepted'].includes(call.state) && <button disabled={busy} onClick={() => void change('cancel', call.id)}>Cancel</button>}
    </li>)}</ul>
  </>;
}
