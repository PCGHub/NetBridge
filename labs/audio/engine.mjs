export const profiles = Object.freeze({excellent:28,good:16,poor:10,extreme:7,offline:0});
export function classify({reachable,rttMs,loss,jitterMs}) {
 if(!reachable)return 'offline';
 if(![rttMs,loss,jitterMs].every(Number.isFinite)||rttMs<0||loss<0||loss>1||jitterMs<0)throw Error('invalid metrics');
 return loss>.2||rttMs>1000||jitterMs>100?'extreme':loss>.07||rttMs>350||jitterMs>50?'poor':loss>.02||rttMs>150||jitterMs>25?'good':'excellent';
}
export function adapt(state, metrics) {
 const target=classify(metrics), levels=['offline','extreme','poor','good','excellent'];
 if(!levels.includes(state.quality))throw Error('invalid state');
 if(levels.indexOf(target)<=levels.indexOf(state.quality))return {quality:target,stable:0,bitrate:profiles[target]};
 const stable=(state.stable||0)+1;
 const quality=stable>=3?levels[levels.indexOf(state.quality)+1]:state.quality;
 return {quality,stable:stable>=3?0:stable,bitrate:profiles[quality]};
}
export function payloadMB(kbps,seconds){if(![kbps,seconds].every(x=>Number.isFinite(x)&&x>=0))throw Error('invalid input');return kbps*1000*seconds*2/8/1e6;}
export function counterDelta(previous,current){if(![previous,current].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error('invalid counter');return current>=previous?current-previous:null;}
