'use client';

import { useState } from 'react';

const cases = [
  ['online', 'Both devices online', 'Verify invitation, explicit acceptance and cancellation. Audio requires an available authorized admission path.'],
  ['recovery', 'Internet interruption', 'Disconnect one device for ten seconds, restore internet and observe synchronization without refresh.'],
  ['weak', 'Weak existing connection', 'Record audio interruptions and recovery only if audio admission is available.'],
  ['switch', 'Wi-Fi to mobile data', 'Switch manually using an existing authorized data connection. Ordinary data charges may apply.'],
  ['duplicate', 'Repeated invitation', 'Observe existing invitation handling; do not enable spending.'],
] as const;
type Outcome = 'not tested' | 'pass' | 'fail' | 'blocked';
type Entry = { outcome: Outcome; seconds: string; notes: string };
const blank: Entry = { outcome: 'not tested', seconds: '', notes: '' };

export function PhysicalChecklist() {
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [device, setDevice] = useState('');
  const [build, setBuild] = useState('');
  const [audio, setAudio] = useState(false);
  function update(id: string, patch: Partial<Entry>) {
    setEntries(old => ({ ...old, [id]: { ...(old[id] ?? blank), ...patch } }));
  }
  function exportReport() {
    const report = {
      kind: 'manual physical observations, not automated certification',
      recordedAt: new Date().toISOString(), build, device, authorizedAudioAvailable: audio,
      cases: cases.map(([id, name]) => ({ id, name, ...(entries[id] ?? blank) })),
      carrierTests: 'blocked pending separate authorization and verified carrier capabilities',
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'netbridge-physical-observations.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <>
    <section className="card">
      <h2>Test session</h2>
      <p>Use existing confirmed test accounts. Do not enter phone numbers, credentials or tokens. Entries stay in this page until exported; reload clears them.</p>
      <label>Device and browser descriptions <input value={device} maxLength={160} onChange={e => setDevice(e.target.value)} /></label>
      <label>Preview commit or build identifier <input value={build} maxLength={80} onChange={e => setBuild(e.target.value)} /></label>
      <label><input type="checkbox" checked={audio} onChange={e => setAudio(e.target.checked)} /> Authorized audio path available</label>
      <p>{cases.filter(([id]) => entries[id]?.outcome === 'pass').length} of {cases.length} manually marked passed. Not a release certification.</p>
    </section>
    {cases.map(([id, name, instruction]) => {
      const entry = entries[id] ?? blank;
      return <section className="card" key={id}>
        <h2>{name}</h2><p>{instruction}</p>
        <label>Observed outcome <select value={entry.outcome} onChange={e => update(id, { outcome: e.target.value as Outcome })}>
          <option value="not tested">Not tested</option><option value="pass">Pass</option><option value="fail">Fail</option><option value="blocked">Blocked</option>
        </select></label>
        <label>Observed elapsed seconds (optional) <input type="number" min="0" step="0.001" value={entry.seconds} onChange={e => update(id, { seconds: e.target.value })} /></label>
        <label>Redacted observations <textarea maxLength={1000} value={entry.notes} onChange={e => update(id, { notes: e.target.value })} /></label>
      </section>;
    })}
    <section className="card">
      <h2>Carrier-dependent tests — blocked</h2>
      <p>Incoming zero-data, outgoing zero-data, both devices zero-data, actual delayed or failed carrier delivery, and sponsored voice calls require verified carrier evidence and separate authorization. Offline status is not proof of zero balance.</p>
      <button type="button" onClick={exportReport}>Export manual observations (JSON)</button>
    </section>
  </>;
}
