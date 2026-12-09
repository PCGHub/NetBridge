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
  const [sync, setSync] = useState<'checking' | 'offline' | 'recovering' | 'synced' | 'unauthorized'>('checking');
  const changing = useRef(false);
  const wake = useRef<() => void>(() => {});
  const request = useRef<{ recipient: string; key: string } | null>(null);
  const revision = useRef(0);
  const [lastSynced, setLastSynced] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    let running = false;
    let pending = false;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    function schedule(delay: number) {
      clearTimeout(timer);
      if (active && !document.hidden && navigator.onLine) timer = setTimeout(refresh, delay);
    }
    async function refresh() {
      if (!active || document.hidden || !navigator.onLine) return;
      if (running || changing.current) { pending = true; return; }
      clearTimeout(timer);
      running = true;
      pending = false;
      const started = revision.current;
      let delay = 15000;
      try {
        const result = await callAction('presence');
        if (!active || started !== revision.current || !navigator.onLine) return;
        if (result.status === 'UNAUTHORIZED') {
          setSync('unauthorized');
          delay = 0;
        } else if (result.status !== 'UNAVAILABLE' && result.data) {
          setState(result.data);
          setSync('synced');
          setLastSynced(Date.now());
          failures = 0;
        } else {
          throw new Error('State unavailable');
        }
      } catch {
        if (active && started === revision.current && navigator.onLine) {
          setSync('recovering');
          delay = Math.min(15000, 1000 * 2 ** Math.min(failures++, 4));
        }
      } finally {
        running = false;
        if (active && delay) schedule(pending ? 0 : delay);
      }
    }
    function reconnect() {
      if (document.hidden) { clearTimeout(timer); return; }
      if (!navigator.onLine) { disconnect(); return; }
      failures = 0;
      setSync('recovering');
      void refresh();
    }
    function disconnect() {
      revision.current++;
      clearTimeout(timer);
      setSync('offline');
    }
    wake.current = () => { void refresh(); };
    reconnect();
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', disconnect);
    document.addEventListener('visibilitychange', reconnect);
    return () => {
      active = false;
      clearTimeout(timer);
      wake.current = () => {};
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', disconnect);
      document.removeEventListener('visibilitychange', reconnect);
    };
  }, []);

  async function change(action: string, target: string, key?: string) {
    if (changing.current || !navigator.onLine || sync !== 'synced') return;
    changing.current = true;
    revision.current++;
    setBusy(true);
    try {
      const result = await callAction(action, target, key);
      revision.current++;
      if (result.data && navigator.onLine && result.status !== 'UNAVAILABLE') setState(result.data);
      if (result.status === 'UNAUTHORIZED') setSync('unauthorized');
      else if (navigator.onLine) setSync('recovering');
      if (action === 'invite' && result.status !== 'UNAVAILABLE') request.current = null;
      const messages: Record<string, string> = {
        OK: 'Call state updated.', DENIED: 'The call could not be updated for this account.',
        EXPIRED: 'The invitation expired. Send a new invitation if needed.',
        INVALID_ACTION: 'Check the recipient call address and try again.',
        IDEMPOTENCY_CONFLICT: 'This request conflicts with an existing invitation. Check recent invitations before retrying.', ALREADY_RINGING: 'An invitation is already ringing.',
        RATE_LIMIT: 'Too many invitations. Try again in a minute.', PAUSED: 'Call activation is paused by an administrator.',
      };
      setMessage(messages[result.status] || 'Call service unavailable. Try again.');
    } catch {
      setMessage('Call service unavailable. Try again.');
    } finally {
      changing.current = false;
      setBusy(false);
      wake.current();
    }
  }

  return <>
    <p role="status">Session synchronization: {sync === 'synced' ? 'Server state synchronized' : sync === 'offline' ? 'Offline — last known state only' : sync === 'unauthorized' ? 'Sign in again to recover' : 'Reconnecting — awaiting server state'}</p>
    {lastSynced !== null && <p className="small">Last successful server refresh: {new Date(lastSynced).toLocaleTimeString()}</p>}
    <p className="small">Recovery refreshes existing invitations from the server. It does not replay actions, reopen expired calls or reconnect audio.</p>
    <p>Your call address <code>{state.address}</code>. Share it with a test participant.</p>
    <form className="card" onSubmit={event => {
      event.preventDefault();
      const recipient = String(new FormData(event.currentTarget).get('recipient') || '').trim();
      if (request.current?.recipient !== recipient) request.current = { recipient, key: crypto.randomUUID() };
      void change('invite', recipient, request.current.key);
    }}>
      <h2>NetBridge calls</h2>
      <label>Recipient call address <input name="recipient" required maxLength={36} /></label>
      <button disabled={busy || sync !== 'synced'}>Send invitation</button>
    </form>
    {message && <p role="status">{message}</p>}
    <h2>Recent invitations</h2>
    {state.calls.length === 0 && <p>No invitations recorded.</p>}
    <ul>{state.calls.map(call => <li key={call.id}>
      {call.outgoing ? 'Outgoing' : 'Incoming'} · {call.state} · {sync !== 'synced' ? 'Recipient presence not current' : call.recipient_reachable ? 'Recipient active' : 'Recipient reachability unverified'}
      {call.allocation_state && ' · Simulated allocation ' + call.allocation_state}
      <section className="card" aria-label="Activation progress">
        <h3>Connectivity activation progress</h3>
        <p className="small">{sync !== 'synced' ? 'Last known information only — waiting for server synchronization.' : 'Latest server report'}</p>
        <ol>
          <li>Invitation: {call.state}</li>
          <li>Data need: unknown from hosted carrier evidence. Offline status is not proof of zero balance.</li>
          <li>Sponsored allocation: {call.allocation_state ?? 'No recorded simulated allocation'} (simulation only)
            <p className="small">{({
              reserved: 'Simulated funds reserved; delivery not confirmed.',
              pending: 'Simulated delivery pending; wait for settlement.',
              unknown: 'Outcome uncertain; reconcile the original allocation before any retry.',
              delivered: 'Simulated delivery recorded; internet connectivity is not established by this result.',
              failed: 'Simulated allocation failed; no delivery confirmed.',
            } as Record<string, string>)[call.allocation_state ?? ''] ?? 'Eligibility and carrier delivery cannot be inferred from this record.'}</p>
          </li>
          <li>Recipient presence: {sync !== 'synced' ? 'Last known state — synchronization required' : call.recipient_reachable ? 'Active session reported by server; connection type unknown' : 'Unverified — awaiting an authenticated recipient session'}</li>
          <li>Audio admission: {sync === 'synced' && call.state === 'accepted' ? 'Eligible to request admission; server checks still required' : 'Not ready'}</li>
        </ol>
        <p className="small">{['expired', 'cancelled', 'paused'].includes(call.state)
          ? 'This invitation cannot proceed in its current state. Delivery alone cannot authorize admission.'
          : sync !== 'synced' ? 'Reconnect to refresh this invitation. No actions are replayed automatically.'
          : call.state === 'accepted' ? 'The recipient accepted. Audio admission is checked separately.'
          : call.recipient_reachable ? 'Waiting for explicit recipient acceptance.'
          : 'Waiting for recipient connectivity. Coverage, mobile data settings and background app availability cannot be verified here.'}</p>
        <p className="small">No real carrier purchase or connectivity activation is performed here.</p>
      </section>
      {call.state === 'ringing' && !call.outgoing && <button disabled={busy || sync !== 'synced'} onClick={() => void change('accept', call.id)}>Accept</button>}
      {sync === 'synced' && call.state === 'accepted' && <Link href={'/audio-lab?call=' + call.id}>Open audio lab</Link>}
      {['ringing', 'accepted'].includes(call.state) && <button disabled={busy || sync !== 'synced'} onClick={() => void change('cancel', call.id)}>{call.state === 'ringing' && !call.outgoing ? 'Decline' : 'Cancel'}</button>}
    </li>)}</ul>
  </>;
}
