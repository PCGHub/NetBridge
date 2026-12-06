'use server';

import { redirect } from 'next/navigation';
import { authClient } from '../../lib/auth';

export async function shutDownSimulation() {
  const auth = await authClient(true);
  const identity = await auth?.auth.getUser();
  if (!auth || identity?.data.user?.app_metadata.role !== 'admin') redirect('/dashboard');
  const { data, error } = await auth.rpc('netbridge_communication_operations', { shutdown: true });
  redirect('/admin?shutdown=' + (error || !data ? 'failed' : 'done'));
}
