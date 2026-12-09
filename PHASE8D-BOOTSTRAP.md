# Phase 8D — Zero-data bootstrap
Issue #6. This phase implements and tests the disposable simulation path. Carrier capability and actual delivery remain open.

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
VTpass/carrier must confirm trusted balance evidence availability, offline provisioning, unrestricted bundle compatibility, delivery semantics and reconciliation. If trusted balance evidence is unavailable, automatic zero-balance sponsorship remains disabled; any alternative explicitly requested sponsorship model requires separate design and approval. Phase 5B remains blocked. No hosted migrations, live purchases, SMS, provider requests, production deployment or VoiceBridge changes. Phase 8B established the synthetic settlement-to-presence boundary. Phase 8D exercises it with delayed and uncertain delivery.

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

## Disposable backend implementation

The existing Phase 6 transaction validates trusted synthetic evidence and the exact quote, then delegates verified recipient, consent, cooldown and budget rules to the original reserve function. The wallet lock, idempotency key and ledger reserve remain atomic. The original allocator prohibits additional outstanding orders for a recipient across callers. Browser presence and offline status cannot supply balance evidence.

Only trusted fixture configuration can choose `success`, `delay`, `failure`, or `uncertain` on a local quote. Delayed dispatch first records `pending` and schedules its first requery for 15 seconds later. Uncertain dispatch schedules its first requery after two seconds. The worker records dispatch once and uses the original simulation order UUID for all requery and settlement work. Trusted quote settings, copied to the order on reserve, determine whether a requery returns a final result and on which attempt. An unresolved poll is backed off by 2, 4, and 8 seconds before the remaining attempts. Four inconclusive polls park the order in `unknown` with its funds held. A separately reviewed definitive fixture result can use the original private settlement function even after automatic polling stops.

Acceptance, cancellation and expiration release only undispatched orders. Definitive dispatched failure releases once. Definitive delivery captures once, including after consent revocation, cancellation, expiry, or wallet shutdown. Reconciliation proceeds even with spending disabled. It updates only order and ledger state. It never updates authenticated presence, invitation validity, acceptance or managed LiveKit authorization.

### Phase 8E readiness

The disposable backend is the basis for Phase 8E testing. Hosted acceptance still requires verified carrier balance evidence, offline-provisioning semantics, an unrestricted eligible catalogue, requery behavior, and separate approval for any physical carrier trial. LiveKit Cloud and worker activation retain their existing security review gates. This implementation remains under `supabase/local-migrations` and is excluded from hosted staging. See the [security review package](supabase/review/MANAGED-CALL-ROOMS.md).

## Verification notes

- Desktop and mobile-emulated Chromium exercised the existing calls, authentication and dashboard surfaces. The two-client test observed pending and delivered states with the recipient offline, checked that there was no admission link before acceptance, and joined the existing audio lab after a fresh server presence report and explicit acceptance.
- PostgreSQL exercised unknown and stale balance, insufficient budget, revocation, quote expiry, delayed, failed and unknown delivery, bounded backoff, late capture and release, one settlement under concurrent workers, and terminal invitation enforcement. The existing browser checklist above remains the manual acceptance reference for hosted Preview.
- Presence remains subject to the existing 40-second server freshness window. The simulator requires trusted zero-balance evidence no more than 60 seconds old and does not restore internet access. Playwright explicitly restored networking before the recipient could report fresh presence.

| Measured local fixture interval | Elapsed |
| --- | ---: |
| Invite interaction to reserved state in the caller UI | 2.219 s |
| First worker tick to delayed simulated settlement | 15.320 s |
| Injected restoration to fresh authenticated presence in the recipient UI | 1.169 s |
| Explicit accept through confirmed audio RTP in both directions | 10.000 s |
| Normal bidirectional audio recovery | 2.258–2.377 s |
| Throttled recovery after the initial audio token expired | 3.492–3.861 s |

Initial admission includes browser navigation, both join interactions and the first usable browser stats. The delayed scenario intentionally waits 15 seconds before its first requery. Over a 2.153-second audio sample, the caller used 10,463 bytes and the recipient used 9,474 bytes of WebRTC transport, approximately 38.9 and 35.2 kb/s per endpoint. Transport totals include protocol overhead and are not carrier billing measurements.
