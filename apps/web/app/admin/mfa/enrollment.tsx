'use client';

import { useActionState } from 'react';
import { enrollTotp, verifyTotp } from './actions';

export function Enrollment({ next }: { next: string }) {
  const [enrollment, enroll, pending] = useActionState(async () => enrollTotp(), null);
  return <>
    <form action={enroll}>
      <button disabled={pending}>{pending ? 'Starting enrollment…' : 'Set up authenticator'}</button>
    </form>
    {enrollment?.error && <p role="alert">{enrollment.error}</p>}
    {enrollment && 'secret' in enrollment && <>
      <p>Add this setup key to your authenticator app. Store it securely.</p>
      <p><code>{enrollment.secret}</code></p>
      <VerifyForm next={next} factors={[{ id: enrollment.id, label: '' }]} enrolling />
    </>}
  </>;
}

export function VerifyForm({ factors, next, enrolling = false }: {
  factors: { id: string; label: string }[];
  next: string;
  enrolling?: boolean;
}) {
  const [error, verify, pending] = useActionState(verifyTotp, null);
  return <form className="card" action={verify}>
    <input type="hidden" name="next" value={next} />
    {error && <p role="alert">{error}</p>}
    {enrolling ? <input type="hidden" name="factorId" value={factors[0].id} /> :
      <label>Authenticator <select name="factorId">{factors.map(factor =>
        <option value={factor.id} key={factor.id}>{factor.label}</option>,
      )}</select></label>}
    <label>Authenticator code <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>
    <button disabled={pending}>{enrolling ? 'Confirm authenticator' : 'Verify'}</button>
  </form>;
}
