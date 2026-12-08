import { redirect } from 'next/navigation';
import { authClient } from '../../../lib/auth';
import { PasswordForm } from './password-form';

export const dynamic = "force-dynamic";

export default async function Recover({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const auth = await authClient();
  const result = await auth?.auth.getUser();
  if (!result?.data.user?.email_confirmed_at) redirect('/account?status=failed');
  const { status } = await searchParams;
  return <main style={{display:'grid',placeItems:'center',minHeight:'75vh',padding:'24px 12px'}}>
    <section className="card" style={{width:'100%',maxWidth:460,boxSizing:'border-box',padding:'clamp(20px, 5vw, 40px)'}}>
    <p>PCGH NetBridge</p>
    <h1>Reset your password</h1>
    <p>Create a new password for your account.</p>
    {status === 'failed' && <p role="status">Could not update the password. Try a different password or request a new recovery link.</p>}
    {status === 'mismatch' && <p role="alert">Passwords must match and contain at least 12 characters.</p>}
    <PasswordForm />
    </section>
  </main>;
}
