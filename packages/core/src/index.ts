export type ConnectionType = 'wifi' | 'cellular' | 'ethernet' | 'unknown';
export type NetworkQuality = 'excellent' | 'good' | 'poor' | 'extreme' | 'offline';
export type AllocationStatus = 'requested' | 'eligibility_verified' | 'budget_reserved' | 'submitted' | 'pending' | 'delivered' | 'failed' | 'unknown' | 'refunded' | 'expired';
export interface ConnectivityObservation { online: boolean; type: ConnectionType; latencyMs?: number; packetLossRatio?: number; downlinkMbps?: number; }
export interface ConnectivityAdvice { quality: NetworkQuality; mode: 'wifi-first' | 'normal-data' | 'low-data' | 'offline-recovery'; canInitiateCall: boolean; warning?: string; }
export function assessConnectivity(observation: ConnectivityObservation): ConnectivityAdvice {
  if (!observation.online) return {quality:'offline',mode:'offline-recovery',canInitiateCall:false,warning:'No verified internet pathway. Cellular signal alone does not establish connectivity.'};
  const latency=observation.latencyMs ?? 150; const loss=observation.packetLossRatio ?? 0; const downlink=observation.downlinkMbps ?? 1;
  if (!Number.isFinite(latency) || latency<0 || !Number.isFinite(loss) || loss<0 || loss>1 || !Number.isFinite(downlink) || downlink<0) throw new Error('Invalid network observation');
  const quality: NetworkQuality = latency > 1000 || loss > .2 || downlink < .05 ? 'extreme' : latency > 350 || loss > .07 || downlink < .3 ? 'poor' : latency > 150 || loss > .02 || downlink < 1 ? 'good' : 'excellent';
  return {quality,mode:quality==='extreme'||quality==='poor'?'low-data':observation.type==='wifi'?'wifi-first':'normal-data',canInitiateCall:true};
}
export interface BudgetPolicy { availableKobo: number; dailyRemainingKobo: number; monthlyRemainingKobo: number; perUserRemainingKobo: number; enabled: boolean; }
export function authorizeReservation(costKobo:number, policy:BudgetPolicy): {authorized:boolean;reason:string} {
  if (!Number.isSafeInteger(costKobo) || costKobo<=0) return {authorized:false,reason:'INVALID_AMOUNT'};
  if (!policy.enabled) return {authorized:false,reason:'SPONSORSHIP_DISABLED'};
  if ([policy.availableKobo,policy.dailyRemainingKobo,policy.monthlyRemainingKobo,policy.perUserRemainingKobo].some(v=>!Number.isSafeInteger(v)||v<0)) return {authorized:false,reason:'INVALID_POLICY'};
  return costKobo <= Math.min(policy.availableKobo,policy.dailyRemainingKobo,policy.monthlyRemainingKobo,policy.perUserRemainingKobo) ? {authorized:true,reason:'AUTHORIZED'} : {authorized:false,reason:'LIMIT_EXCEEDED'};
}
export const allowedTransitions: Record<AllocationStatus, readonly AllocationStatus[]> = {
  requested:['eligibility_verified','failed','expired'],eligibility_verified:['budget_reserved','failed','expired'],budget_reserved:['submitted','failed','expired'],submitted:['pending','delivered','failed','unknown'],pending:['delivered','failed','unknown','expired'],delivered:[],failed:['refunded'],unknown:['delivered','failed','refunded'],refunded:[],expired:[]
};
export function canTransition(from: AllocationStatus,to:AllocationStatus):boolean { return allowedTransitions[from].includes(to); }
export function validateIdempotencyKey(key:string):boolean{return /^[A-Za-z0-9_-]{16,128}$/.test(key);}
export function validNigerianMsisdn(value:string):boolean{return /^\+234[789][01]\d{8}$/.test(value);}
export function recommendedOpusBitrateKbps(quality:NetworkQuality):number {return ({excellent:28,good:16,poor:10,extreme:7,offline:0})[quality];}

export { summarizeProbes, type ProbeSample } from "./probe.js";
