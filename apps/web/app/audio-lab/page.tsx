import Link from 'next/link';
import { redirect } from 'next/navigation';
import { authClient } from '../../lib/auth';
import { AudioLab } from './lab';
import { LiveKitRoom } from './livekit-room';

export const dynamic = 'force-dynamic';

export default async function AudioLabPage({ searchParams }: { searchParams: Promise<{ call?: string }> }) {
  const auth = await authClient();
  const identity = await auth?.auth.getUser();
  if (!identity?.data.user?.email_confirmed_at) redirect('/account');
  const { call } = await searchParams;
  return <main>
    <Link href="/dashboard">Account dashboard</Link>
    <h1>NetBridge audio lab</h1>
    <AudioLab />
    {call && process.env.NETBRIDGE_LIVEKIT_URL && <LiveKitRoom callId={call} />}
    {call && !process.env.NETBRIDGE_LIVEKIT_URL && <p>The independent LiveKit lab is unavailable here.</p>}
  </main>;
}
