# Security constraints

- Real data purchase API is hard-disabled (`503`), not merely UI-hidden.
- No credentials included; `.env*` ignored apart from `.env.example`.
- Database schema revoked from `anon` and `authenticated`, with RLS enabled; **no user self-service access policies are ready**.
- No real MSISDN ownership confirmation, rate limits, role management, admin kill switch, webhook signature validation or production financial invariants are implemented yet.
- Provider simulator is in-memory, nonpersistent and unsuitable for concurrent/persistent funds accounting.
- The provider/webhook endpoints do not accept orders or callbacks until implemented securely.
- Do not launch real sponsorship before a security review and explicit authorization.
