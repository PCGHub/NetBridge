# NetBridge Phase 6 — offline activation laboratory
Run `node --test activation.test.mjs` with Node 22+. This is a pure decision planner, not a network service. Inputs are synthetic trusted-server fixtures; never accept consent, eligibility, budget or reachability claims directly from a client. Budget checks are advisory; Phase 3 must perform atomic reservation, idempotency and reconciliation. No provider calls, SMS, USSD, or live purchases occur.

## Integration gates
- Authenticate online caller, verify both users' consent and phone ownership, enforce recipient cooldown, fraud limits and idempotency in durable storage.
- For offline caller, Wi-Fi or usable preallocated data can restore connectivity. USSD/SMS require operator-supported provisioning, authorization, cost verification and secure request binding; flags are hypothetical, default off. No automatic dialing or SMS interception.
- For online caller/offline recipient, reserve budget, dispatch once through provider, reconcile unknown status, wait for authenticated device reachability, then issue fresh call admission. Delivery does not prove connectivity or wake a closed browser.
- Both offline without bootstrap: cannot initiate on an internet-only app.
- Physical lab: two consenting test phones, record carrier, OS, data balance, Wi-Fi state, request/delivery/reachability/admission timestamps, failures and actual charges. Start with simulated tests; real allocations require explicit approval. Test expired invitations, device offline after delivery, duplicate triggers, and no coverage. Do not claim free or zero-rated data; sponsor pays, bundles may be consumed by other apps.
- Outstanding: integration with repository, persistent activation state machine and worker, authenticated telemetry, operator contracts, real device tests, hosted acceptance. No phase completion claim until verified.
