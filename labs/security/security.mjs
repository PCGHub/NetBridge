import {createHmac,timingSafeEqual} from 'node:crypto';
export function authorize(input){
 const {actor,recipient,policy,costKobo,usage,now}=input;
 if(!policy?.enabled || policy.live!==false) return 'DISABLED';
 if(!actor?.verified || actor.suspended || !actor.id) return 'UNAUTHORIZED';
 if(!recipient?.verified || recipient.revoked || recipient.ownerId!==actor.id || recipient.consent!==true) return 'RECIPIENT_DENIED';
 if(!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(recipient.consentUntil)||recipient.consentUntil<=now) return 'CONSENT_EXPIRED';
 if(!Number.isSafeInteger(costKobo)||costKobo<=0) return 'INVALID_AMOUNT';
 const limits=['availableKobo','dailyRemainingKobo','monthlyRemainingKobo','userRemainingKobo'];
 if(limits.some(k=>!Number.isSafeInteger(policy[k])||policy[k]<costKobo)) return 'LIMIT_DENIED';
 if(!Number.isSafeInteger(usage?.attempts)||usage.attempts<0||!Number.isSafeInteger(policy.maxAttempts)||policy.maxAttempts<=0||usage.attempts>=policy.maxAttempts) return 'RATE_DENIED';
 if(!Number.isSafeInteger(policy.cooldownMs)||policy.cooldownMs<0||!Number.isSafeInteger(usage.lastAttempt)||usage.lastAttempt<0||usage.lastAttempt>now||now-usage.lastAttempt<policy.cooldownMs) return 'COOLDOWN';
 return 'AUTHORIZED_SIMULATION';
}
export function verifyWebhook({rawBody,timestamp,signature,secret,now,maxSkewMs=300000}){
 if(!Buffer.isBuffer(rawBody)||rawBody.length>65536||typeof secret!=='string'||Buffer.byteLength(secret)<32||!Number.isSafeInteger(timestamp)||!Number.isSafeInteger(now)||!Number.isSafeInteger(maxSkewMs)||maxSkewMs<0||Math.abs(now-timestamp)>maxSkewMs||typeof signature!=='string'||!/^[a-f0-9]{64}$/i.test(signature)) return false;
 const expected=createHmac('sha256',secret).update(String(timestamp)+'.').update(rawBody).digest();
 return timingSafeEqual(expected,Buffer.from(signature,'hex'));
}
// Demonstration only: production must atomically persist event IDs and state changes.
export class ReplayGuard { #seen=new Set(); accept(provider,event){if(typeof provider!=='string'||typeof event!=='string'||!provider||!event||provider.length>128||event.length>256)return false;const key=JSON.stringify([provider,event]);if(this.#seen.has(key))return false;this.#seen.add(key);return true;} }
export function canAdmin(actor){return actor?.verified===true&&actor.suspended===false&&actor.serverRole==='admin'&&actor.mfaVerified===true;}
