import { NextResponse } from 'next/server';
import { authClient } from '../../../../../lib/auth';
import { readSimulationAccount } from '../../../../../lib/simulation-account';

export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store' };
  const auth = await authClient();
  const identity = await auth?.auth.getUser();
  if (!auth || !identity?.data.user?.email_confirmed_at) {
    return NextResponse.json({ eligible: false, verified: false, simulation: true }, { status: 401, headers });
  }
  const summary = await readSimulationAccount(auth);
  if (!summary) {
    return NextResponse.json({ eligible: false, verified: false, simulation: true }, { status: 503, headers });
  }
  return NextResponse.json({
    eligible: summary.eligible,
    verified: summary.recipientVerified,
    simulation: true,
    requestsEnabled: false,
  }, { headers });
}
