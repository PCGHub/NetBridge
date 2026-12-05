# PCGH NetBridge recovery

- Repository https://github.com/PCGHub/NetBridge
- Branch https://github.com/PCGHub/NetBridge/tree/feat/netbridge-foundation
- Draft PR https://github.com/PCGHub/NetBridge/pull/1
- Latest verified application commit: `533194845fc0be3ad4724f35a520fc3e6e4eeb81`.
- Latest verified rollout commit and pushed tip before this recovery update: `51dfb8a6a42e814330e5e9d506f8c3cc511a1605`. The next commit updates only recovery metadata. Resolve the current pushed branch tip with `git ls-remote origin refs/heads/feat/netbridge-foundation`. The working directory is `/workspace/NetBridge`.

## Current state

The authenticated simulation reservation API uses PostgreSQL for recipient consent, account eligibility, idempotency, audit, throttling and wallet reservations. Both the HTTP route and database API require explicit enablement. Administrator enrollment and step-up use Supabase TOTP. The original README is intact.

All six migrations passed against disposable PostgreSQL 17. The Next.js production server passed desktop and mobile Chromium fixture tests, including reservation submission and administrator MFA. Node.js 24 dependency install, type checking and production build passed, with 16 workspace tests, 70 lab tests, six commercial tests and zero reported npm audit advisories. Hosted Supabase has not been exercised.

## Resume

Run the full local checks in [DEPLOYMENT.md](DEPLOYMENT.md). See [TEST-REPORT.md](TEST-REPORT.md) for coverage and [OUTSTANDING.md](OUTSTANDING.md) for open work. Application changes are committed and pushed. Use `git show --stat 533194845fc0be3ad4724f35a520fc3e6e4eeb81` for exact paths and `git status --short --branch` to check the working tree.

NetBridge Dev now exists as the approved project at ref `gtszgdefljhplzeikewa`. The cloud proxy returned CONNECT HTTP 403 for the project endpoint, dashboard and Management API. No Supabase credential bindings were present. A draft proposes the three required HTTPS host grants and the project URL. Hosted migrations, catalog inspection, advisors, SMTP and hosted authentication and reservations remain pending.

The six migration files are unchanged. The local PostgreSQL 17 catalog check recorded 21 RLS-enabled tables, 32 indexes, zero direct client policies, the expected RPC and worker grants, and both simulation switches off before fixture tests.

Next action: review and apply the saved cloud network draft, obtain operator access to NetBridge Dev through the secured dashboard or CLI, and follow [SUPABASE-DEV-ROLLOUT.md](SUPABASE-DEV-ROLLOUT.md). Run the hosted preflight and ordered migration plan before changing Auth or enabling simulation. Vercel preview requires access to an independent NetBridge project and repository permission for the Vercel GitHub App. No preview URL or deployment ID is verified.
