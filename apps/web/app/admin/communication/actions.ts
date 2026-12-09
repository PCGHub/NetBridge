'use server';

import { redirect } from 'next/navigation';
import { changeOrdinaryCalls } from '../../../lib/ordinary-call-operations';

export async function updateOrdinaryCalls(form: FormData) {
  const result = await changeOrdinaryCalls(form.get('operation'), form.get('revision'));
  if (result.outcome === 'UNAUTHORIZED') redirect('/account');
  if (result.outcome === 'FORBIDDEN') redirect('/dashboard');
  if (result.outcome === 'MFA_REQUIRED') redirect('/admin/mfa?next=%2Fadmin%2Fcommunication');
  redirect('/admin/communication?result=' + result.outcome);
}
