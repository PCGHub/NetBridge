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
