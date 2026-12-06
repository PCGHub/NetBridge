# Phase 6 automatic data allocation

[Issue #2](https://github.com/PCGHub/NetBridge/issues/2) is independent of VTpass Phase 5B. The development branch adds a candidate in `supabase/local-migrations` for disposable testing. The hosted CLI staging script never includes this directory. No hosted database rollout is part of this phase. The existing wallet, sponsorship API and VTpass switches stay off outside disposable fixtures.

## Policy

An authenticated invitation triggers one attempt to reserve simulated data through the existing reservation engine. A trusted local fixture must record the recipient's carrier, explicit cellular data unavailability and a known zero-MB balance. The observation expires after 60 seconds. A fresh active recipient heartbeat suppresses allocation. Missing presence, an offline client, unknown connectivity, an unknown balance and stale or future observations establish no eligibility.

The private synthetic catalogue supports the existing MTN and Glo simulation products. A quote must match the carrier, allow unrestricted data, be unexpired and match the fixed 10,000-kobo simulated charge. The policy selects the valid quote with the latest expiry, then its ID. Unsupported carriers and missing or stale quotes fail closed. Quote and observation tables have RLS and no application client grant. The migration seeds no quotes or observations.

The existing engine remains responsible for verified recipient ownership, opted-in consent, positive integer kobo, the wallet and per-user period limits, cooldown, idempotency and wallet serialization. Duplicated invites cannot reserve twice. The existing worker checks the exact selected order against current consent, eligibility, quote and connectivity evidence before it settles. If those conditions no longer hold, it releases the queued reservation. Cancellation and expiry continue to use the established release path.

The simulation cannot establish connectivity on a device without data. All evidence is synthetic. There are no provider requests, SMS, live purchases or changes to VoiceBridge.

## Verification

`bash supabase/tests/run-local.sh` runs the candidate against disposable PostgreSQL. It covers authorization, explicit need, unsupported or restricted data, stale quotes, revoked consent, budget and recipient limits, concurrent duplicate events and the existing ledger and worker. The branch Preview is suitable for reviewing the interface. Hosted automatic allocation is outside this checkpoint.
