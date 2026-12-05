# NetBridge handoff

Continue from `feat/netbridge-foundation` in https://github.com/PCGHub/NetBridge/pull/1. The original README is preserved. See [recovery](CODEX-RESUME.md) for checkpoint verification and [status](DEVELOPMENT-STATUS.md) before starting new work.

The application exposes read-only simulation and optional Supabase account access. The authenticated dashboard reads a sanitized account-only SQL summary. The simulated worker polls durable orders in isolated PostgreSQL. Browser write endpoints remain disabled. Offline labs do not contact providers or VoiceBridge.

Run the checks in [deployment](DEPLOYMENT.md). Resume with independent hosted auth and worker readiness plus a protected simulated request path after consent, persistent rate limits and audit controls are wired. Keep real purchases disabled and require separate approval for hosted resources or operator and device trials.
