'use client';
import { useState } from 'react';
import { defaults, defaultTiers, populations, project, type Inputs } from './model';

const fields: [keyof Inputs,string,number,number,boolean?][] = [
 ['active','Daily active users (% registered)',0,100], ['conversion','Paying users (% registered)',0,100],
 ['sponsored','Sponsored users (% paying)',0,100], ['price','Monthly subscription (NGN)',0,1000000],
 ['minutes','Sponsored minutes per eligible payer',0,44640], ['callMinutes','Mean sponsored call minutes',1,1440],
 ['bundleMb','Bundle size (MB)',1,1000000], ['bundlePrice','Bundle price (NGN)',0,1000000],
 ['providerFee','Provider fee per allocation (NGN)',0,1000000],
 ['expiryDays','Bundle validity (days)',1,365,true], ['allocationDays','Sponsorship use days/month',1,30,true],
 ['endpoints','Sponsored endpoints per call',1,2,true], ['overhead','Extra data allowance (%)',0,1000],
 ['fee','Payment fee (% revenue)',0,100], ['paymentFixed','Fixed payment fee per payer (NGN)',0,1000000],
 ['fraud','Fraud allowance (% sponsorship)',0,100], ['operationsPerActive','Operating cost per active user (NGN)',0,1000000],
 ['operationsFixed','Fixed monthly operating cost (NGN)',0,1000000000],
 ['peak','Peak concurrent endpoints (% daily active)',0,100],
 ['dailyMediaMinutes','Daily media minutes per active endpoint',0,1440],
 ['apiPerActive','API requests per active user/day',0,100000], ['dbPerApi','Database operations per API request',0,1000],
 ['peakFactor','Peak-to-average traffic multiplier',1,100], ['margin','Target operating contribution margin (%)',0,100],
 ['apiUnitRps','Planning API requests/s per instance',1,100000], ['dbUnitOps','Planning DB operations/s per unit',1,100000],
 ['mediaUnitEndpoints','Planning endpoints per SFU',1,100000], ['workerUnitRps','Planning transactions/s per worker',1,100000],
];
const money = (n: number|null) => n === null ? 'Not available' :
  new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:2}).format(n);
const number = (n: number) => n.toLocaleString('en-NG',{maximumFractionDigits:2});
function bounded(value: string, min: number, max: number, integer = false) {
  const n = Math.min(max,Math.max(min,Number(value)));
  return integer ? Math.round(n) : n;
}

export function CommercialCalculator() {
  const [inputs,setInputs] = useState(defaults);
  const [tiers,setTiers] = useState(defaultTiers);
  const [registered,setRegistered] = useState<number>(1000);
  const projections = populations.map((n,i)=>project(n,inputs,tiers[i]));
  const r = projections[populations.findIndex(n=>n===registered)];

  return <>
    <section className="card">
      <h2>Scenario assumptions</h2>
      <p>Transport is based on the Phase 9 28.61 kb/s disposable sample. Prices, fees, traffic and infrastructure tiers are editable planning assumptions.</p>
      <label>Registered users <select aria-label="Registered users" value={registered} onChange={e=>setRegistered(Number(e.target.value))}>
        {populations.map(n=><option key={n} value={n}>{number(n)}</option>)}
      </select></label>
      {fields.map(([key,label,min,max,integer])=><label key={key}>{label}<input type="number" min={min} max={max}
        step={integer?1:'any'} value={inputs[key]}
        onChange={e=>setInputs({...inputs,[key]:bounded(e.target.value,min,max,integer)})}/></label>)}
      <details><summary>Monthly infrastructure tiers</summary>
        {populations.map((n,i)=><label key={n}>{number(n)} registered (NGN)<input type="number" min={0}
          max={1000000000} value={tiers[i]} onChange={e=>{
            const value=bounded(e.target.value,0,1000000000);
            setTiers(current=>current.map((tier,index)=>index===i?value:tier));
          }}/></label>)}
      </details>
      <button type="button" onClick={()=>{setInputs(defaults);setTiers(defaultTiers);}}>Reset assumptions</button>
    </section>
    <section className="card" aria-live="polite">
      <h2>Monthly estimate — {number(registered)} registered</h2>
      <p>Daily active {number(r.active)} · Paying {number(r.paying)} · Sponsored {number(r.sponsored)} · Peak concurrent endpoints {number(r.peak)}</p>
      <p>{number(r.windows)} allocation windows · {number(r.bundlesPerSponsored)} bundles per sponsored payer · {number(r.unusedMb)} MB unused across the cohort</p>
      <p>Revenue {money(r.revenue)} · Sponsorship {money(r.sponsorship)} including provider fees {money(r.providerCharges)} · Payment fees {money(r.payments)}</p>
      <p>Infrastructure {money(r.infrastructure)} · Operations {money(r.operations)} · Fraud allowance {money(r.fraud)}</p>
      <p>Expenditure {money(r.expenditure)} · <strong>Operating contribution {money(r.contribution)}</strong></p>
      <p>Break-even subscription {money(r.breakEven)} · Sustainable minutes per sponsored payer {r.allowanceMinutes ?? 'Not available'}</p>
      <p>Sponsorship per call {money(r.perCall)} · Per minute {money(r.perMinute)} · Total per active user {money(r.perActive)} · Total per payer {money(r.perPayer)}</p>
    <p>Total expenditure per modeled sponsored call {money(r.loadedPerCall)} · Per sponsored minute {money(r.loadedPerMinute)}</p>
    </section>
    <section className="card">
      <h2>Scale comparison</h2>
      <p>Planning units use the editable throughput and endpoint assumptions above. Use independent load measurements for capacity decisions.</p>
      {populations.map((n,i)=>{
        const s=projections[i];
        return <div key={n}><h3>{number(n)} registered</h3>
          <p>Active {number(s.active)} · Paying {number(s.paying)} · Peak endpoints {number(s.peak)}</p>
          <p>API {number(s.apiDaily)}/day, {number(s.apiPeak)}/s peak · DB {number(s.dbPeak)} operations/s peak</p>
          <p>Provider {number(s.providerTransactions)}/month, {number(s.workerPeak)}/s peak · Media {number(s.peakMbps)} Mb/s peak, {number(s.monthlyGB)} GB/month</p>
          <p>Planning units: {s.apiUnits} API, {s.dbUnits} database, {s.mediaUnits} SFU, {s.workerUnits} worker</p>
          <p>Revenue {money(s.revenue)} · Expenditure {money(s.expenditure)} · Contribution {money(s.contribution)}</p>
        </div>;
      })}
    </section>
  </>;
}
