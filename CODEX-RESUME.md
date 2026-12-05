# PCGH NetBridge recovery

- Repository https://github.com/PCGHub/NetBridge
- Branch `feat/netbridge-foundation`, draft PR https://github.com/PCGHub/NetBridge/pull/1
- Baseline and last verified application commit `315589fa10b983a6d1693330b209da6a8a05a300`. Both hosted verify jobs succeeded.
- Working directory `/workspace/NetBridge`. Use `git log -3 --oneline`, `git status --short`, and `git ls-remote origin refs/heads/feat/netbridge-foundation` to resolve the current checkpoint and pushed SHA.
- Current work covers phases 3–4 first. All nine supplied archives were inspected, including prototype source. The foundation README and existing fail-closed APIs are the baseline.
- Install and test with Node.js 24, `npm ci`, `npm run typecheck`, `npm test`, `npm audit --audit-level=moderate`, and `npm run build`.
- Preview variables are `NETBRIDGE_SIMULATION_ONLY` and `NETBRIDGE_ENABLE_SPONSORSHIP_WRITES`. This checkpoint adds no credential requirements and makes no new database changes.
- Hosted database creation, live purchases, production deployment and VoiceBridge changes are out of scope. No hosted credentials or physical proof have been established.
- This checkpoint changes this file and DEVELOPMENT-PROGRESS.json. Check the working tree before resuming.
- Next action: implement and validate the shared reachability probe and transactional simulation storage against disposable PostgreSQL.

## Simulation and connectivity checkpoint

The PostgreSQL 17 migration and disposable integration tests passed via `bash supabase/tests/run-local.sh`. The wallet serializes cross-session reservation and settlement. The engine is owner-only, with no HTTP worker or authenticated API wiring yet. Connectivity probes are integrated in the web dashboard through a shared typed summarizer. The repository also includes offline labs from the Phase 5–10 and 12 kits. Their 70 JavaScript and six Python tests passed. The Phase 3 in-memory model was superseded by the SQL engine.

Changed files include `supabase/migrations/0002_simulation_engine.sql`, `supabase/tests/`, `apps/web/app/api/v1/connectivity/probe/route.ts`, `apps/web/components/diagnostics.tsx`, `packages/core/{src,tests}/probe.*`, `labs/`, `package.json` and the CI workflow. Next verify local browser and API behavior, audit dependencies, and advance authentication without granting access to the owner-only wallet.

## Latest verified application checkpoint

- Verified and pushed application commit `7c7f7c6ec86c1ea28ca9ec4e7e9ae686ff305e74`. The recovery-only commit after it records this SHA. Resolve the exact current remote SHA with `git ls-remote`.
- Current phase is independent preview readiness. Last completed application work was protected SSR account access, account-only allocation summary, stale-snapshot safeguards and the worker role. Changes include `apps/web/{app,lib,proxy.ts}`, `supabase/migrations/0003_*.sql` through `0005_*.sql`, `supabase/tests/`, `scripts/run-simulation-worker.sh`, `tests/browser/`, workspace manifests and CI. Use `git show --stat 7c7f7c6` for exact file paths. Application work was committed and pushed before recording this checkpoint.
- All five migrations passed on disposable PostgreSQL 17. There are no hosted migration results. Browser smoke passed at two viewports with synthetic auth. Build, typecheck, 16 workspace tests, 70 lab tests, six commercial tests and dependency audit passed. See TEST-REPORT.md for commands and limits.
- Account variables include `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NETBRIDGE_APP_ORIGIN`. A simulation worker requires `NETBRIDGE_SIMULATION_WORKER_ENABLED` and the libpq connection variables in DEPLOYMENT.md.
- Remaining blockers are approved dedicated Supabase, SMTP, Vercel team/project access, verified operator contracts and sandbox credentials, and approved physical test devices. Official VTpass and Airtel documentation returned CONNECT proxy HTTP 403. Cloud has SSH configured and no HTTP preview URL. No Vercel deployment ID exists.
- Exact next action: run `bash supabase/tests/run-local.sh` and `npm run build && bash tests/browser/run-local.sh` from the current branch, then use an approved independent Supabase environment to verify email and account flows while implementing the protected simulated reservation API with consent, rate limits and audit records. See OUTSTANDING.md for the remaining phases.
