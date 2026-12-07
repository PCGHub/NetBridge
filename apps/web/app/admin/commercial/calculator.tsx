'use client';
import { useState } from 'react';

const defaults = { active:30, conversion:10, price:1000, minutes:100, bundleMb:25, bundlePrice:50, endpoints:1, overhead:25, fee:3, infra:20000, other:0, peak:5 };
type Inputs = typeof defaults;
const fields: [keyof Inputs,string,number,number][] = [
 ['active','Daily active users (% registered)',0,100], ['conversion','Paying users (% registered)',0,100],
 ['price','Monthly subscription (NGN)',0,1000000], ['minutes','Sponsored minutes per paying user/month',0,44640],
 ['bundleMb','Bundle size (MB)',1,1000000], ['bundlePrice','Bundle cost including provider fee (NGN)',0,1000000],
 ['endpoints','Sponsored endpoints per call (1 or 2)',1,2], ['overhead','Extra data allowance (%)',0,1000],
 ['fee','Payment fee (% revenue)',0,100], ['infra','Monthly infrastructure per scenario (NGN)',0,1000000000],
 ['other','Other monthly operating costs per scenario (NGN)',0,1000000000], ['peak','Peak simultaneous active endpoints (% daily active)',0,100]
];
const money = (n:number) => new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:2}).format(n);
const mbPerMinute = 28.61*60/8000;
export function CommercialCalculator() {
 const [v,setV] = useState<Inputs>(defaults);
 const [registered,setRegistered] = useState(1000);
 const scales = [100,1000,10000,100000,500000,1000000];
 const perEndpointMb = v.minutes*mbPerMinute*(1+v.overhead/100);
 const bundles = Math.ceil(perEndpointMb/v.bundleMb)*v.endpoints;
 const perPayer = bundles*v.bundlePrice;
 function estimate(n:number) {
  const active = Math.floor(n*v.active/100);
  const paying = Math.floor(n*v.conversion/100);
  const revenue = paying*v.price;
  const sponsorship = paying*perPayer;
  const fees = revenue*v.fee/100;
  const total = sponsorship+fees+v.infra+v.other;
  return {active,paying,peak:Math.ceil(active*v.peak/100),revenue,sponsorship,fees,total,contribution:revenue-total};
 }
 const r=estimate(registered);
 const breakEven = r.paying>0 && v.fee<100 ? (r.sponsorship+v.infra+v.other)/r.paying/(1-v.fee/100) : null;
 return <>
 <section className="card"><h2>Scenario assumptions</h2>
 <p>Phase 9 recipient transport sample: 28.61 kb/s (0.214575 MB/minute), excluding HTTP/signaling. Defaults are illustrative, not carrier quotes. Bundle rounding assumes reuse across the month; expiry and unrelated traffic may increase cost. Paying users alone receive modeled sponsorship.</p>
 <label>Registered users <select value={registered} onChange={e=>setRegistered(Number(e.target.value))}>{scales.map(n=><option key={n} value={n}>{n.toLocaleString()}</option>)}</select></label>
 {fields.map(([key,label,min,max])=><label key={key}>{label}<input type="number" min={min} max={max} step={key==='endpoints'?1:'any'} value={v[key]} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n))setV(old=>({...old,[key]:key==='endpoints'?Math.round(Math.min(max,Math.max(min,n))):Math.min(max,Math.max(min,n))}));}}/></label>)}
 <button type="button" onClick={()=>setV(defaults)}>Reset assumptions</button></section>
 <section className="card" aria-live="polite"><h2>Monthly estimate — {registered.toLocaleString()} registered</h2>
 <p>Daily active: {r.active.toLocaleString()} · Paying: {r.paying.toLocaleString()} · Peak concurrent endpoints (assumption): {r.peak.toLocaleString()}</p>
 <p>Data per sponsored endpoint: {perEndpointMb.toFixed(2)} MB · Bundles per payer: {bundles} · Sponsorship per payer: {money(perPayer)}</p>
 <p>Revenue: {money(r.revenue)} · Sponsorship: {money(r.sponsorship)} · Payment fees: {money(r.fees)}</p>
 <p>Total modeled cost: {money(r.total)}</p><p><strong>Modeled contribution: {money(r.contribution)}</strong></p>
 <p>Break-even subscription: {breakEven===null?'Not available':money(breakEven)}</p>
 <p>Cost per daily active user/month: {r.active?money(r.total/r.active):'Not available'}</p>
 <p>Data sponsorship cost per sponsored minute: {v.minutes?money(perPayer/v.minutes):'Not available'}</p>
 </section>
 <section className="card"><h2>Scale comparison</h2><p>Same fixed infrastructure assumption at every scale, not a capacity forecast. Adjust infrastructure separately for each scale before commercial decisions.</p>
 {scales.map(n=>{const s=estimate(n);return <div key={n}><h3>{n.toLocaleString()} registered</h3><p>Active {s.active.toLocaleString()} · Paying {s.paying.toLocaleString()} · Peak endpoints {s.peak.toLocaleString()}</p><p>Revenue {money(s.revenue)} · Cost {money(s.total)} · Contribution {money(s.contribution)}</p></div>})}
 <p>Contribution is not net profit. Taxes, support, fraud, refunds, acquisition and expiry must be included in assumptions before launch. No unlimited sponsored data promise.</p></section>
 </>;
}
