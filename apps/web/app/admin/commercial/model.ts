export const populations = [100, 1000, 10000, 100000, 500000, 1000000] as const;
export const endpointKbps = 28.61; // Phase 9 recipient WebRTC transport, excluding signaling.
const days = 30;
const mbPerMinute = endpointKbps * 60 / 8000;

// Planning inputs, not vendor prices or verified service capacity.
export const defaults = {
  active:30, conversion:10, sponsored:100, price:1000, minutes:100, callMinutes:5,
  bundleMb:25, bundlePrice:50, providerFee:2, expiryDays:7, allocationDays:10,
  endpoints:1, overhead:25, fee:3, paymentFixed:10, fraud:5,
  operationsPerActive:5, operationsFixed:10000, peak:5, dailyMediaMinutes:10,
  apiPerActive:20, dbPerApi:2, peakFactor:10, margin:20,
  apiUnitRps:50, dbUnitOps:150, mediaUnitEndpoints:250, workerUnitRps:5,
};
export type Inputs = typeof defaults;
export const defaultTiers = [12000,25000,150000,900000,4200000,8000000];

export function project(registered: number, v: Inputs, infrastructure: number) {
  const active = Math.floor(registered*v.active/100);
  const paying = Math.floor(registered*v.conversion/100);
  const sponsored = Math.floor(paying*v.sponsored/100);
  const peak = Math.ceil(active*v.peak/100);
  const windows = Math.min(v.allocationDays, Math.ceil(days/v.expiryDays));
  const grossMbPerMinute = mbPerMinute * (1+v.overhead/100);
  const dataMb = v.minutes*grossMbPerMinute;
  const bundlesPerWindow = Math.ceil(dataMb/windows/v.bundleMb);
  const bundlesPerSponsored = bundlesPerWindow*windows*v.endpoints;
  const providerTransactions = sponsored*bundlesPerSponsored;
  const unusedMb = Math.max(0, bundlesPerWindow*windows*v.bundleMb-dataMb)*v.endpoints*sponsored;
  const revenue = paying*v.price;
  const providerCharges = providerTransactions*v.providerFee;
  const sponsorship = providerTransactions*v.bundlePrice + providerCharges;
  const fraud = sponsorship*v.fraud/100;
  const payments = revenue*v.fee/100 + paying*v.paymentFixed;
  const operations = v.operationsFixed + active*v.operationsPerActive;
  const nonPaymentCosts = sponsorship+fraud+operations+infrastructure;
  const expenditure = nonPaymentCosts+payments;
  const breakEven = paying && v.fee<100 ? (nonPaymentCosts/paying+v.paymentFixed)/(1-v.fee/100) : null;
  const sponsoredMinutes = sponsored*v.minutes;
  const calls = sponsoredMinutes/v.callMinutes;
  const usable = revenue*(1-v.fee/100-v.margin/100)-paying*v.paymentFixed-operations-infrastructure;
  const windowCost = (v.bundlePrice+v.providerFee)*(1+v.fraud/100)*windows*v.endpoints*sponsored;
  const allowanceMinutes = sponsored && windowCost>0
    ? Math.max(0, Math.min(44640, Math.floor(Math.floor(usable/windowCost)*windows*v.bundleMb/grossMbPerMinute)))
    : null;

  const apiDaily = active*v.apiPerActive;
  const apiPeak = apiDaily*v.peakFactor/86400;
  const dbPeak = apiPeak*v.dbPerApi;
  const workerPeak = providerTransactions*v.peakFactor/(days*86400);
  const peakMbps = peak*endpointKbps*(1+v.overhead/100)/1000;
  const monthlyGB = active*v.dailyMediaMinutes*days*grossMbPerMinute/1000;
  return {active,paying,sponsored,peak,windows,bundlesPerSponsored,providerTransactions,unusedMb,
    revenue,providerCharges,sponsorship,fraud,payments,operations,infrastructure,expenditure,
    contribution:revenue-expenditure,breakEven,allowanceMinutes,
    perCall:calls ? (sponsorship+fraud)/calls : null,
    perMinute:sponsoredMinutes ? (sponsorship+fraud)/sponsoredMinutes : null,
    loadedPerCall:calls ? expenditure/calls : null,
    loadedPerMinute:sponsoredMinutes ? expenditure/sponsoredMinutes : null,
    perActive:active ? expenditure/active : null,perPayer:paying ? expenditure/paying : null,
    apiDaily,apiPeak,dbPeak,workerPeak,peakMbps,monthlyGB,
    apiUnits:Math.ceil(apiPeak/v.apiUnitRps), dbUnits:Math.ceil(dbPeak/v.dbUnitOps),
    mediaUnits:Math.ceil(peak/v.mediaUnitEndpoints), workerUnits:Math.ceil(workerPeak/v.workerUnitRps)};
}
