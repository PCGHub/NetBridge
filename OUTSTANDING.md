# NetBridge follow-up

1. Set up a **new independent** Supabase project with explicit approval; never connect existing PCGH production database.
2. Implement Supabase login and verified phone ownership, API authentication/authorization, admin roles, endpoint-specific rate limits, consent and fraud controls.
3. Implement transactional PostgreSQL RPC for reserve/capture/release/limit enforcement, idempotent dispatch via persistent outbox/worker and reconciliation of uncertain purchases. Do not use in-memory simulator for financial ledger.
4. Implement signed provider webhooks, replay protection, status polling, operator mapping and current price catalog; test approved sandbox first.
5. Implement admin dashboard and emergency shutdown, persistent eligible recipients and allocation history.
6. Add latency and loss probes, WebRTC/Opus two-phone lab and data accounting, guarded physical tests.
7. No live purchase, real production integration, deployment or physical claim without explicit user approval.
