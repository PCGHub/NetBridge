'use client';
import { useState } from 'react';
import { updatePassword } from '../actions';

export function PasswordForm() {
  const [visible, setVisible] = useState(false);
  return <form className="card" action={updatePassword}>
    <p>Choose a new password with at least 12 characters.</p>
    <label>New password <input type={visible ? 'text' : 'password'} name="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
    <label>Confirm password <input type={visible ? 'text' : 'password'} name="confirmPassword" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
    <button type="button" aria-pressed={visible} onClick={() => setVisible(v => !v)}>{visible ? 'Hide passwords' : 'Show passwords'}</button>
    <button type="submit">Update password</button>
  </form>;
}
