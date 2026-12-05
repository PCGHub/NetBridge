import type { Metadata } from 'next';import './style.css';
export const metadata:Metadata={title:'PCGH NetBridge | Connectivity Laboratory',description:'Independent sponsored-data simulation and connectivity diagnostic foundation'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
