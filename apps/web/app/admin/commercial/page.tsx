import Link from 'next/link';
import { requireAdmin } from '../../../lib/admin-auth';
import { CommercialCalculator } from './calculator';

export const dynamic = 'force-dynamic';
export default async function CommercialPage() {
  await requireAdmin('/admin');
  return <main><Link href="/admin">Administration</Link><h1>Commercial planning laboratory</h1>
    <p>Illustrative forecasts only. No billing, purchases, live balances or verified capacity claims.</p>
    <CommercialCalculator />
  </main>;
}
