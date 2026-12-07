import type { Metadata } from 'next';
import Link from 'next/link';
import './style.css';
export const metadata: Metadata = {title:'PCGH NetBridge | Connectivity Laboratory',description:'Independent sponsored-data simulation and connectivity diagnostics'};
const links = [['/','⌂','Home'],['/calls','☎','Calls'],['/dashboard','▤','Dashboard'],['/#connectivity','◉','Connectivity'],['/#sponsorship','◇','Sponsored data'],['/audio-lab','♫','Audio laboratory'],['/physical-tests','✓','Physical tests'],['/account','⚙','Account access'],['/admin','▣','Administration'],['/admin/allocation','◇','Allocation laboratory'],['/admin/commercial','▤','Commercial laboratory']];
export default function RootLayout({children}:{children:React.ReactNode}) {
 return <html lang="en"><body><div className="workspace"><aside className="sidebar"><Link className="wordmark" href="/">PCGH <strong>NetBridge</strong></Link><nav aria-label="Main navigation">{links.map(([href,icon,label])=><Link key={href} href={href}><span aria-hidden="true">{icon}</span>{label}</Link>)}</nav><div className="sidebar-bottom">Independent development preview<br/>Simulation only</div></aside><div className="workspace-content"><div className="mobile-bar"><Link className="wordmark" href="/">PCGH <strong>NetBridge</strong></Link><details><summary>Menu</summary><nav aria-label="Mobile navigation">{links.map(([href,icon,label])=><Link key={href} href={href}>{icon}　{label}</Link>)}</nav></details></div>{children}</div></div></body></html>
}
