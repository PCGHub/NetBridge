'use server';

import { redirect } from 'next/navigation';
import { authClient } from '../../../lib/auth';

type Enrollment = { id: string; secret: string; error?: never } | { error: string };

async function adminClient() {
  const auth = await authClient(true);
  const identity = await auth?.auth.getUser();
  const user = identity?.data.user;
  if (!auth || !user?.email_confirmed_at) redirect('/account');
  if (user.app_metadata.role !== 'admin') redirect('/dashboard');
  return auth;
}

export async function enrollTotp(): Promise<Enrollment> {
  const auth = await adminClient();
  const { data, error } = await auth.auth.mfa.listFactors();
  if (error || !data) return { error: 'Could not check existing factors.' };
  if (data.all.some(factor => factor.status === 'verified')) {
    return { error: 'Use your existing factor or contact the recovery operator.' };
  }
  for (const factor of data.all.filter(item => item.factor_type === 'totp' && item.status === 'unverified')) {
    const result = await auth.auth.mfa.unenroll({ factorId: factor.id });
    if (result.error) return { error: 'Could not replace the unfinished enrollment.' };
  }
  const result = await auth.auth.mfa.enroll({ factorType: 'totp', issuer: 'PCGH NetBridge' });
  if (result.error || !result.data) return { error: 'Could not enroll an authenticator.' };
  return { id: result.data.id, secret: result.data.totp.secret };
}

export async function verifyTotp(_previous: string | null, form: FormData): Promise<string | null> {
  const auth = await adminClient();
  const id = form.get('factorId');
  const code = form.get('code');
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)
    || typeof code !== 'string' || !/^\d{6}$/.test(code)) return 'Verification failed. Enter a current code.';
  const { data, error } = await auth.auth.mfa.listFactors();
  if (error || !data?.all.some(factor => factor.id === id && factor.factor_type === 'totp')) {
    return 'Verification failed. Enter a current code.';
  }
  const result = await auth.auth.mfa.challengeAndVerify({ factorId: id, code });
  if (result.error) return 'Verification failed. Enter a current code.';
  redirect('/admin');
}
