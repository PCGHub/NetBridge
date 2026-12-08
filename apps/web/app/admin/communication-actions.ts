'use server';

import { redirect } from 'next/navigation';
import { requireAdmin } from '../../lib/admin-auth';

export async function shutDownSimulation() {
  const { auth } = await requireAdmin('/admin/financial', true);
  const { data, error } = await auth.rpc('netbridge_communication_operations', { shutdown: true });
  const stopped = !error && data?.communicationsPaused === true
    && data.walletEnabled === false && data.reservationEnabled === false;
  redirect('/admin/financial?shutdown=' + (stopped ? 'done' : 'failed'));
}
