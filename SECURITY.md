# Security constraints

- Real data purchase API is hard-disabled (`503`), not merely UI-hidden.
- No credentials included; `.env*` ignored apart from `.env.example`.
- Database schema revoked from `anon` and `authenticated`, with RLS enabled; **no user self-service access policies are ready**.
- No real MSISDN ownership confirmation, rate limits, role management, admin kill switch, webhook signature validation or production financial invariants are implemented yet.
- Provider simulator is in-memory, nonpersistent and unsuitable for concurrent/persistent funds accounting.
- The provider/webhook endpoints do not accept orders or callbacks until implemented securely.
- Do not launch real sponsorship before a security review and explicit authorization.

## Consolidation controls

The database simulation uses owner-only SQL routines and RLS on every table. A single wallet row serializes reservation and settlement. The durable queue excludes unknown orders from automatic processing, and a unique settlement index prevents both capture and release from being recorded for one reservation. The HTTP sponsorship and webhook endpoints remain disabled.

The account routes verify identity server-side and use HTTP-only cookies. The protected admin route requires verified email, server-controlled app metadata and AAL2. Hosted Supabase authentication, admin MFA enrollment, rate limits, provider signatures, persistent abuse monitoring and delegated consent are still pending. The example HMAC and replay tests under `labs/security` use synthetic inputs and do not protect any public endpoint.
