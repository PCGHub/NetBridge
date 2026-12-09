import 'server-only';
import { redirect } from 'next/navigation';
import { authClient } from './auth';

export function adminDestination(value: unknown) {
  return value === '/admin/financial' || value === '/admin/communication' ? value : '/admin';
}

export async function requireAdminIdentity(writable = false) {
  const auth = await authClient(writable);
  const identity = await auth?.auth.getUser();
  const user = identity?.data.user;
  if (!auth || !user?.email_confirmed_at) redirect('/account');
  if (user.app_metadata.role !== 'admin') redirect('/dashboard');
  return { auth, user };
}

export async function requireAdmin(destination: string, writable = false) {
  const { auth, user } = await requireAdminIdentity(writable);
  const { data, error } = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || data?.currentLevel !== 'aal2') {
    redirect('/admin/mfa?next=' + encodeURIComponent(adminDestination(destination)));
  }
  return { auth, user };
}
