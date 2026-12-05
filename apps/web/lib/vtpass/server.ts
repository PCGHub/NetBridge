import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { authClient } from '../auth';
import { VtpassSandbox } from './adapter';

export function sandboxProvider() {
  try {
    return new VtpassSandbox({
      baseUrl: process.env.VTPASS_BASE_URL,
      apiKey: process.env.VTPASS_API_KEY,
      publicKey: process.env.VTPASS_PUBLIC_KEY,
      secretKey: process.env.VTPASS_SECRET_KEY,
    });
  } catch {
    return null;
  }
}

export async function sandboxAdmin() {
  const auth = await authClient(true);
  const identity = await auth?.auth.getUser();
  const user = identity?.data.user;
  if (!auth || !user?.email_confirmed_at || user.app_metadata.role !== 'admin') return null;
  const { data } = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel === 'aal2' ? user.id : null;
}

export function acceptanceGateway(actor: string) {
  const key = process.env.NETBRIDGE_SUPABASE_SANDBOX_SECRET_KEY;
  const project = 'https://gtszgdefljhplzeikewa.supabase.co';
  if (!key?.startsWith('sb_secret_') || process.env.NEXT_PUBLIC_SUPABASE_URL !== project) return null;
  const client = createClient(project, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  return async (action: string, parameters: Record<string, unknown> = {}) => {
    const { data, error } = await client.rpc('netbridge_vtpass_acceptance', { ...parameters, action, actor });
    if (error || !data) return { code: 'UNAVAILABLE' };
    return data;
  };
}

export function purchasesEnabled() {
  return process.env.NETBRIDGE_SIMULATION_ONLY === 'true' && process.env.NETBRIDGE_ENABLE_VTPASS_SANDBOX_WRITES === 'true';
}
