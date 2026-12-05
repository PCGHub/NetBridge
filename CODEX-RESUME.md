# PCGH NetBridge recovery

- Repository https://github.com/PCGHub/NetBridge
- Branch https://github.com/PCGHub/NetBridge/tree/feat/netbridge-foundation
- Draft PR https://github.com/PCGHub/NetBridge/pull/1
- Latest verified application commit: `533194845fc0be3ad4724f35a520fc3e6e4eeb81`.
- Latest pushed branch commit at the time this file was written: `533194845fc0be3ad4724f35a520fc3e6e4eeb81`. The next commit updates only recovery metadata. Resolve the current pushed branch tip with `git ls-remote origin refs/heads/feat/netbridge-foundation`. The working directory is `/workspace/NetBridge`.

## Current state

The authenticated simulation reservation API uses PostgreSQL for recipient consent, account eligibility, idempotency, audit, throttling and wallet reservations. Both the HTTP route and database API require explicit enablement. Administrator enrollment and step-up use Supabase TOTP. The original README is intact.

All six migrations passed against disposable PostgreSQL 17. The Next.js production server passed desktop and mobile Chromium fixture tests, including reservation submission and administrator MFA. Node.js 24 dependency install, type checking and production build passed, with 16 workspace tests, 70 lab tests, six commercial tests and zero reported npm audit advisories. Hosted Supabase has not been exercised.

## Resume

Run the full local checks in [DEPLOYMENT.md](DEPLOYMENT.md). See [TEST-REPORT.md](TEST-REPORT.md) for coverage and [OUTSTANDING.md](OUTSTANDING.md) for open work. Application changes are committed and pushed. Use `git show --stat 533194845fc0be3ad4724f35a520fc3e6e4eeb81` for exact paths and `git status --short --branch` to check the working tree.

Next action: obtain access to an approved independent NetBridge Supabase project and preview SMTP, then execute [AUTH-ACCEPTANCE.md](AUTH-ACCEPTANCE.md) before enabling simulated writes in a protected preview. Vercel preview additionally needs NetBridge project access on the intended team and the Vercel GitHub App's repository access. No preview URL or deployment ID has been verified.
