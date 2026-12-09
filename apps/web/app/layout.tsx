import type { Metadata } from 'next';
import Link from 'next/link';
import { authClient } from '../lib/auth';
import { logout } from './account/actions';
import './style.css';
export const metadata: Metadata = {title:'PCGH NetBridge | Connectivity Laboratory',description:'Independent sponsored-data simulation and connectivity diagnostics'};
const workspace = [['/','⌂','Home'],['/dashboard','▤','Dashboard'],['/calls','☎','Calls'],['/dashboard#connectivity','◉','Connectivity diagnostics'],['/#sponsorship','◇','Sponsored data'],['/audio-lab','♫','Audio laboratory'],['/physical-tests','✓','Physical tests']];
const administration = [['/admin','▣','Admin overview'],['/admin/communication','☎','Communication Operations'],['/admin/financial','◇','Financial controls'],['/admin/providers','▤','Provider diagnostics'],['/admin/allocation','◇','Allocation laboratory'],['/admin/commercial','▤','Commercial laboratory'],['/admin/mfa','⚙','Administrator MFA']];
function Navigation({admin,signedIn,label}:{admin:boolean;signedIn:boolean;label:string}) {
 return <nav aria-label={label}>
 <div className="nav-heading">User workspace</div>
 {workspace.map(([href,icon,name])=><Link key={href} href={href}><span aria-hidden="true">{icon}</span>{name}</Link>)}
 {admin && <><div className="nav-heading">Administration</div>{administration.map(([href,icon,name])=><Link key={href} href={href} prefetch={false}><span aria-hidden="true">{icon}</span>{name}</Link>)}</>}
 <div className="nav-heading">Account</div>
 <Link href={signedIn?'/dashboard':'/account'}><span aria-hidden="true">⚙</span>{signedIn?'My account':'Sign in / register'}</Link>
 {signedIn && <form action={logout}><button className="nav-signout">Sign out</button></form>}
 </nav>;
}
export default async function RootLayout({children}:{children:React.ReactNode}) {
 const auth=await authClient();
 const result=await auth?.auth.getUser();
 const user=result?.data.user;
 const signedIn=Boolean(user?.email_confirmed_at);
 const admin=signedIn && user?.app_metadata.role==='admin';
 return <html lang="en"><body><div className="workspace"><aside className="sidebar"><Link className="wordmark" href="/">PCGH <strong>NetBridge</strong></Link><Navigation admin={admin} signedIn={signedIn} label="Main navigation"/><div className="sidebar-bottom">Independent development preview<br/>Simulation only</div></aside><div className="workspace-content"><div className="mobile-bar"><Link className="wordmark" href="/">PCGH <strong>NetBridge</strong></Link><details><summary>Menu</summary><Navigation admin={admin} signedIn={signedIn} label="Mobile navigation"/></details></div>{children}</div></div></body></html>
}
