# NetBridge development status

NetBridge is an independent simulation application with a Next.js frontend, shared TypeScript packages, and an isolated PostgreSQL simulation engine. The authenticated dashboard has a scoped read path for eligibility and allocation history. Account setup is optional. The admin route has role and MFA gates, with operational controls still pending.

| Phase | Status | Evidence and remaining work |
| --- | --- | --- |
| 1. Feasibility | In progress | Existing research and official links retained. Direct VTpass and Airtel documentation checks failed at the cloud proxy. Verify pricing, portability, operator terms and regulatory requirements. |
| 2. Foundation | Hosted database baseline reported complete; auth fixture-tested | Registration, login, email confirmation, recovery, reload and protected routes wired through Supabase SSR. Browser fixture checks do not establish real email delivery. Recipient consent and device labels pass local tests. Phone ownership sync reads confirmed Supabase data. Hosted SMS, SMTP and account acceptance remain open. Admin TOTP enrollment and step-up are fixture-tested. |
| 3. Sponsorship | Locally verified | Integer-kobo PostgreSQL wallet, cooldown, idempotency, daily and monthly ceilings, persistent queue and ledger, delayed and uncertain outcomes, and a least-privilege simulated worker. Authenticated simulation reservations, per-user rate limits and audit are implemented with default-off database enablement. Hosted deployment remains pending. |
| 4. Connectivity | Locally verified | Active nonce probe, shared aggregation, status changes and offline recovery tested. Bandwidth, RTP loss and jitter, durable offline requests and server-side rate limiting remain open. |
| 5. Provider | Locally verified Sandbox integration | Server-side four-network catalogue, admin diagnostics, durable reservation and requery. Actual VTpass catalogue and virtual acceptance are pending protected Preview access. |
| 6. Activation | Mock-tested | Decision planning and delivery/reachability gates exercised. Persistent activation and licensed operator channels remain open. |
| 7. Audio | Mock-tested | Audio policy, payload estimates and counter deltas exercised. LiveKit/WebRTC transport, negotiated profiles, impaired-link testing and measurement remain open. |
| 8. Security | Locally verified in part | RLS, scoped SQL reads, worker privileges, SQL cross-account isolation and concurrent budget enforcement verified. Admin workflows, persistent rate limiting, provider signatures, fraud tooling and wider acceptance remain open. |
| 9. Acceptance | Physical verification pending | Two-phone runbook, evidence template and field validator are available. No carrier balances or physical calls measured. |
| 10. Commercial | Locally verified model | Illustrative forecast and six local tests. Actual prices, payments, persisted usage, analytics UI and capacity remain open. |
| 11. Preview | Hosted verification pending | Workspace production build and local Chromium checks pass. Vercel team access and independent project have not been verified. |
| 12. VoiceBridge | Mock-tested | Offline admission contract, consent and reconciliation gates exercised. Service authentication, identity mapping and real VoiceBridge integration remain pending. |

See [tests](TEST-REPORT.md), [deployment](DEPLOYMENT.md), and [recovery](CODEX-RESUME.md).

The hosted rollout comment verifies all eight migrations applied in NetBridge Dev, 21 private RLS tables, 45 indexes, and no remaining foreign-key index findings. Cloud access still blocks direct hosted verification and account acceptance. [Hosted rollout](SUPABASE-DEV-ROLLOUT.md)
