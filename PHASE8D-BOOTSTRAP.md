# Phase 8D — Zero-data bootstrap design
Issue #6. Baseline 8c7172d. Design only; no provider capability or delivery is certified by this document.

## Selected architecture
The online caller submits an authenticated invitation. The server may eventually request carrier provisioning for an independently verified, consenting recipient, subject to trusted fresh zero-balance evidence, compatible unrestricted quote and existing Phase 6 limits. The recipient does not need IP connectivity to receive a carrier-side provisioning event if supported by the carrier. Cellular registration, coverage, compatible SIM/APN and enabled mobile data are prerequisites for subsequent cellular IP access. A web application cannot turn on mobile data, force OS background execution or guarantee push reception.

## State boundaries
Reuse the existing invitation, reservation, worker and admission paths. These are conceptual milestones, not new database enums:
- NEED_UNKNOWN: no trusted evidence; no spending. Missing heartbeat, failed probe, airplane mode and browser offline are not balance evidence.
- ELIGIBLE: fresh trusted carrier evidence, verified recipient, consent, compatible quote and budget; recheck before dispatch.
- RESERVED: atomic existing ledger reservation; one invitation/idempotency key, no duplicate dispatch.
- DELIVERY_PENDING: provider outcome unknown; retain reservation and reconcile original reference with bounded backoff; never retry purchase blindly.
- DELIVERY_CONFIRMED: authoritative matching provider transaction and bundle activation evidence; not proof of internet access.
- CONNECTIVITY_CONFIRMED: fresh authenticated recipient session; may be Wi-Fi, so does not prove carrier delivery.
- ACCEPTED: recipient explicitly accepts valid invitation; existing server admission checks before audio token.
- EXPIRED/CANCELLED: stop invitation/admission; release only undispatched or definitively failed allocations. An ambiguous or delivered provider transaction requires reconciliation, not automatic refund or second purchase.

## Timing and alternatives
For disposable fixtures only, use a proposed 60-second connectivity observation window bounded by invitation expiry; poll with bounded backoff and stop on terminal state. No production timing commitment. A late delivery must not reopen an expired invitation. Provider transaction reconciliation may outlive the invitation. SMS/USSD notification requires separate authorization and provider support; it is not an internet transport. Carrier zero-rating requires commercial/network agreement. Wi-Fi is a fallback, not proof of sponsored data delivery.

## Acceptance matrix
1. Offline recipient with unknown/stale balance: no reserve or purchase.
2. Verified synthetic zero balance and consent: one reserve despite duplicate requests.
3. Pending or unknown delivery: no second purchase, no admission.
4. Confirmed simulated delivery while offline: no presence or admission.
5. Inject connectivity restoration separately: authenticated presence then explicit acceptance and audio admission.
6. Expiry, cancellation, revocation, quote change: fail closed; late delivery reconciled without reopening call.
7. No cellular coverage, mobile data disabled, background app suspended: report unmet prerequisite, never promise automatic recovery.
8. Physical carrier test (future separate authorization): establish known zero balance with carrier evidence, cellular registration and Wi-Fi off; verify exact bundle activation, data connectivity, authenticated presence and call acceptance independently. Record timings and failures; do not infer balance from offline status.

## External gates
VTpass/carrier must confirm trusted balance evidence availability, offline provisioning, unrestricted bundle compatibility, delivery semantics and reconciliation. If trusted balance evidence is unavailable, automatic zero-balance sponsorship remains disabled; any alternative explicitly requested sponsorship model requires separate design and approval. Phase 5B remains blocked. No hosted migrations, live purchases, SMS, provider requests, production deployment or VoiceBridge changes. Phase 8B already tests the core synthetic settlement-to-presence separation. Additional implementation and fixture verification remain pending.

## Frontend implementation and backend handoff
Development commits 8476969 and f1d3c6a update the existing call panel without changing the server contract. The panel displays invitation state, simulated allocation state, independently reported recipient presence, and admission readiness. The last successful presence refresh is timestamped; offline/recovering state is explicitly stale. After an action the client requests a fresh server snapshot rather than replaying the action. Existing polling/backoff and idempotency keys remain in use.

| Existing allocation state | Display interpretation |
| --- | --- |
| null | No recorded simulated allocation; eligibility unknown |
| reserved | Reservation only |
| pending | Await settlement |
| unknown | Reconcile original allocation; no blind retry |
| delivered | Simulated delivery only; not proof of connectivity |
| failed | No confirmed delivery |

No new browser-derived balance or eligibility inference is introduced. The UI does not disclose private eligibility or budget reasons. It does not initiate purchases or independently grant audio admission. A paused invitation is currently blocked, not necessarily permanently terminal under every hosted schema version.

### Frontend acceptance checklist
- Open calls with no invitations: empty state shown.
- Verify each existing allocation state renders its own explanation.
- Disconnect browser: stale presence and disabled actions; reconnect: authoritative refresh and updated timestamp.
- Confirm delivered allocation with absent recipient presence does not show connectivity confirmation.
- Confirm accepted and synchronized call exposes the existing audio-lab link; terminal calls do not.
- Confirm unknown allocation warns against blind retry; no new purchase control exists.
- Confirm action errors and subsequent refresh do not silently replay invitations.

### Remaining backend work (Codex)
Inspect actual Phase 6 local candidate and hosted baseline differences before modifying anything. Integrate configurable synthetic delivery and bounded original-reference reconciliation with the existing ledger and admission paths. Keep provider outcomes independent of authenticated presence; preserve terminal state and reconcile late delivery without reopening invitations. Add disposable regression coverage for every acceptance case above and in the acceptance matrix, including concurrency, consent revocation, expiry and real two-client audio. Report exact timings and distinguish injected restoration from carrier provisioning. Do not apply hosted migrations, bypass previous restrictions, enable purchases, send SMS, create paid services or modify VoiceBridge. CI and physical Preview acceptance are separate verification gates.
