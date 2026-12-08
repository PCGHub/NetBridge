'use server';

import { redirect } from 'next/navigation';
import { authClient } from '../../lib/auth';
import { authConfig } from '../../lib/auth-config';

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

export async function updatePassword(form: FormData) {
  const auth = await authClient(true);
  if (!auth) redirect('/account?status=unavailable');
  const { data: { user } } = await auth.auth.getUser();
  if (!user?.email_confirmed_at) redirect('/account?status=failed');
  const password = input(form, 'password', 128);
  if (password.length < 12 || password !== input(form, 'confirmPassword', 128)) redirect('/account/recover?status=mismatch');
  const { error } = await auth.auth.updateUser({ password });
  if (error) redirect('/account/recover?status=failed');
  await auth.auth.signOut({ scope: 'global' });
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
