'use server';

import { redirect } from 'next/navigation';
import { authClient } from '../../lib/auth';
import { authConfig } from '../../lib/auth-config';
import { recoveryContext, setPasswordRecovery } from '../../lib/password-recovery';

function input(form: FormData, key: string, max: number) {
  const value = form.get(key);
  return typeof value === 'string' && value.length <= max ? value : '';
}

export async function login(form: FormData) {
  const auth = await authClient(true);
  if (!auth) redirect('/account?status=unavailable');
  const email = input(form, 'email', 254).trim();
  const password = input(form, 'password', 128);
  if (!email || !password) redirect('/account?status=failed');
  const { error } = await auth.auth.signInWithPassword({ email, password });
  if (error) redirect('/account?status=failed');
  redirect('/dashboard');
}

export async function register(form: FormData) {
  const config = authConfig();
  const auth = await authClient(true);
  if (!config || !auth) redirect('/account?status=unavailable');
  const email = input(form, 'email', 254).trim();
  const password = input(form, 'password', 128);
  if (!email || password.length < 12) redirect('/account?status=invalid');
  await auth.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: config.appOrigin + '/auth/confirm' },
  });
  redirect('/account?status=check-email');
}

export async function recover(form: FormData) {
  const config = authConfig();
  const auth = await authClient(true);
  if (!config || !auth) redirect('/account?status=unavailable');
  const email = input(form, 'email', 254).trim();
  if (!email) redirect('/account?status=invalid');
  await auth.auth.resetPasswordForEmail(email, { redirectTo: config.appOrigin + '/auth/confirm?type=recovery' });
  redirect('/account?status=check-email');
}

export async function verifyRecoveryFactor(form: FormData) {
  const context = await recoveryContext(true);
  if (context.status !== 'ready') redirect('/account?status=recovery-' + context.status);
  if (!context.needsMfa) redirect('/account/recover');
  const factorId = input(form, 'factorId', 36);
  const code = input(form, 'code', 6);
  if (!/^\d{6}$/.test(code) || !context.factors.some(factor => factor.id === factorId)) {
    redirect('/account/recover?status=mfa-failed');
  }
  const result = await context.auth.auth.mfa.challengeAndVerify({ factorId, code });
  if (result.error) redirect('/account/recover?status=mfa-failed');
  redirect('/account/recover');
}

export async function updatePassword(form: FormData) {
  const context = await recoveryContext(true);
  if (context.status !== 'ready') redirect('/account?status=recovery-' + context.status);
  if (context.needsMfa) redirect('/account/recover?status=mfa-required');
  const password = input(form, 'password', 128);
  if (password.length < 12) redirect('/account/recover?status=password-length');
  if (password !== input(form, 'confirmPassword', 128)) redirect('/account/recover?status=mismatch');
  const { data, error } = await context.auth.auth.updateUser({ password });
  if (error || data?.user?.id !== context.user.id) {
    if (['session_not_found','session_expired','bad_jwt'].includes(error?.code ?? '')) {
      await setPasswordRecovery(null);
      redirect('/account?status=recovery-expired');
    }
    const status = error?.code === 'insufficient_aal' ? 'mfa-required'
      : error?.code === 'same_password' ? 'same-password'
      : error?.code === 'weak_password' ? 'weak-password'
      : error?.code === 'reauthentication_needed' ? 'reauthentication-needed'
      : 'failed';
    redirect('/account/recover?status=' + status);
  }
  await setPasswordRecovery(null);
  const { error: logoutError } = await context.auth.auth.signOut({ scope: 'global' });
  if (logoutError) {
    await context.auth.auth.signOut({ scope: 'local' });
    redirect('/account?status=password-updated-session-warning');
  }
  redirect('/account?status=password-updated');
}

export async function logout() {
  const auth = await authClient(true);
  if (auth) {
    const { error } = await auth.auth.signOut({ scope: 'local' });
    if (error) redirect('/dashboard?status=logout-failed');
  }
  redirect('/account');
}

export async function googleLogin() {
  const config = authConfig();
  const auth = await authClient(true);
  if (!config || !auth) redirect('/account?status=unavailable');
  const { data, error } = await auth.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: config.appOrigin + '/auth/confirm', skipBrowserRedirect: true },
  });
  if (error || !data.url) redirect('/account?status=google-unavailable');
  redirect(data.url);
}
