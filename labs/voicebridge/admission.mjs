// Pure reference policy. Inputs must originate from authenticated server-side records.
export function decide({call, grant, recipient, now, gates}) {
 if (!gates?.integrationEnabled || !gates?.securityAccepted || !gates?.physicalAccepted) return 'DISABLED';
 if (!Number.isSafeInteger(now) || !call?.id || !call.caller || !call.recipient || call.caller===call.recipient || !Number.isSafeInteger(call.expiresAt) || call.expiresAt<=now || call.state!=='ringing') return 'INVALID_CALL';
 if (!recipient || recipient.id!==call.recipient || !recipient.verified || !recipient.consent || !Number.isSafeInteger(recipient.consentExpiresAt) || recipient.consentExpiresAt<=now) return 'DENIED';
 if (recipient.reachable===true) return 'READY_NO_SPONSORSHIP';
 if (!grant) return 'REQUEST_SPONSORSHIP';
 if (grant.callId!==call.id || grant.recipient!==call.recipient || grant.caller!==call.caller) return 'DENIED';
 if (grant.status==='delivered') return 'WAIT_FOR_REACHABILITY';
 if (['pending','unknown','reserved','submitted'].includes(grant.status)) return 'RECONCILE_EXISTING';
 return 'STOP';
}
