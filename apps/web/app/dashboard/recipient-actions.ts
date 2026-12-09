'use server';

import { redirect } from 'next/navigation';
import { authClient } from '../../lib/auth';

async function verifiedAccount() {
  const auth = await authClient(true);
  const identity = await auth?.auth.getUser();
  if (!auth || !identity?.data.user?.email_confirmed_at) redirect('/account');
  return auth;
}

function read(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

export async function updateRecipientControls(form: FormData) {
  const auth = await verifiedAccount();
  const operation = read(form, 'operation');
  const id = read(form, 'itemId');
  const label = read(form, 'label');
  if (!['sync_phone', 'grant_consent', 'revoke_consent', 'add_device', 'revoke_device'].includes(operation)
    || (id && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
    || label.length > 64) redirect('/dashboard?recipient=failed');

  const { data, error } = await auth.rpc('netbridge_update_recipient_controls', {
    operation, item_id: id || null, label: label || null,
  });
  redirect('/dashboard?recipient=' + (error || data !== 'OK' ? 'failed' : 'updated'));
}

export async function startPhoneVerification(form: FormData) {
  const auth = await verifiedAccount();
  const phone = read(form, 'phone');
  if (process.env.NETBRIDGE_ENABLE_PHONE_OTP !== 'true' || !/^\+234[789][01]\d{8}$/.test(phone)) {
    redirect('/dashboard?recipient=failed');
  }
  const { error } = await auth.auth.updateUser({ phone });
  if (error) redirect('/dashboard?recipient=failed');
  redirect('/dashboard?recipient=phone-code');
}

export async function confirmPhoneVerification(form: FormData) {
  const auth = await verifiedAccount();
  const phone = read(form, 'phone');
  const token = read(form, 'token');
  if (process.env.NETBRIDGE_ENABLE_PHONE_OTP !== 'true' || !/^\+234[789][01]\d{8}$/.test(phone) || !/^\d{6}$/.test(token)) {
    redirect('/dashboard?recipient=failed');
  }
  const { error } = await auth.auth.verifyOtp({ phone, token, type: 'phone_change' });
  if (error) redirect('/dashboard?recipient=phone-code-failed');
  const result = await auth.rpc('netbridge_update_recipient_controls', { operation: 'sync_phone' });
  redirect('/dashboard?recipient=' + (result.error || result.data !== 'OK' ? 'failed' : 'updated'));
}
