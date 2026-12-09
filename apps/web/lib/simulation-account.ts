import 'server-only';
import type { authClient } from './auth';

interface SimulationSummary {
  simulation: true;
  recipientVerified: boolean;
  eligible: boolean;
  allocations: {
    id: string;
    product_id: string;
    state: string;
    amount_kobo: number;
  }[];
}

export async function readSimulationAccount(auth: NonNullable<Awaited<ReturnType<typeof authClient>>>) {
  const { data, error } = await auth.rpc('netbridge_simulation_account_summary');
  const summary = data as Partial<SimulationSummary> | null;
  if (error || summary?.simulation !== true
    || typeof summary.recipientVerified !== 'boolean' || typeof summary.eligible !== 'boolean'
    || !Array.isArray(summary.allocations)) return null;
  return {
    simulation: summary.simulation,
    recipientVerified: summary.recipientVerified,
    eligible: summary.eligible,
    allocations: summary.allocations,
  };
}
