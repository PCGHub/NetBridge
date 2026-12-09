# NetBridge security

- Auth verifies the Supabase identity on the server. Administrative operations
  require confirmed email, administrator app metadata and AAL2. Password
  recovery binds a short-lived marker to the verified session and steps up
  with the enrolled factor where required.
- Private database tables enforce RLS and deny direct browser access.
  Narrow authenticated RPCs expose account-scoped reads and explicitly
  authorized operations. Disposable tests verify cross-account and worker
  isolation. Hosted deployment of local-only migrations requires review.
- Reservation HTTP requests enforce exact origin, a bounded input and a
  constrained product set. SQL enforces verified ownership, consent expiry
  and revocation, persistent rate limits, caps, cooldowns, and idempotency.
  The wallet lock serializes reserves and settlement. Uncertain outcomes
  retain their hold and use bounded reconciliation of the original reference.
- Emergency simulation shutdown requires AAL2 and disables the wallet,
  reservation API and call activation. Vercel application deployment markers
  block reservation writes and VTpass sandbox purchase and requery routes.
  Direct database RPCs depend on the independently configured database flags.
- VTpass configuration accepts the sandbox origin only. The public webhook
  remains disabled because provider signature validation is not configured.
  Laboratory HMAC tests do not protect a public endpoint.
- Server credentials belong in scoped secret bindings. Keep tokens, credentials,
  phone numbers and raw provider payloads out of logs, tests and issue reports.

See [Phase 12 release evidence](PHASE12-FINAL-REPORT.md) for hosted and carrier
gates, and [the incident runbook](PHASE12-OPERATIONS.md) for response procedures.
