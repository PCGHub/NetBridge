# NetBridge validation

## Local and fixture results

| Command or check | Result |
| --- | --- |
| `npm ci --no-audit --no-fund` | Clean lockfile install on Node.js 24 |
| `npm run typecheck`, `npm run build` | Workspace TypeScript and optimized Next.js build passed |
| `npm test` | 16 tests passed |
| `npm run test:labs` | 70 fixture and offline tests passed |
| `python3 -B -m unittest discover -s labs/commercial` | Six commercial model tests passed |
| `npm audit --audit-level=moderate` | Zero known vulnerabilities reported |
| `actionlint`, `bash -n`, `git diff --check` | Workflow, shell syntax and whitespace checks passed |
| `bash supabase/tests/run-local.sh` | Disposable PostgreSQL 17. SQL migrations, 21-table RLS, client isolation, self-only history, budget, idempotency, worker privilege, delayed/unknown outcomes, shutdown and stale-snapshot races checked. Authenticated reservations also exercised consent denial, cross-account idempotency separation, replay conflicts, durable throttling and audit rows. |
| `bash tests/browser/run-local.sh` | Chromium 1365×900 and 390×844. Hydration, viewport overflow, probe, offline recovery, same-origin simulation reservation, malformed request rejection, fixture confirmation/login/reload/sign-out/recovery, forged admin metadata rejection and administrator TOTP enrollment and step-up. Mobile viewport emulation only. |

The local HTTP smoke covered the simulation homepage, catalogue, connectivity status and probe, probe validation, account and eligibility access, transaction denial and disabled request, diagnostics and webhook routes. A loopback probe load check returned all 750 expected nonce responses at up to 30 concurrent requests. The observed p95s were 4 ms for 50 requests at concurrency 1, 35 ms for 200 at 10, and 98 ms for 500 at 30. This is an application probe measurement on one machine. It does not establish database, telephony, or production capacity.

## Pending external verification

No real SMTP delivery, hosted Supabase acceptance, operator sandbox call, physical phone test, financial transaction or Vercel deployment occurred. Static workflow linting does not represent a separate full application lint suite. Use the draft pull request to verify the hosted run results for the exact commit.

## NetBridge Dev rollout rehearsal

The six migration files ran unchanged on disposable PostgreSQL 17. The read-only catalog query found 21 RLS-enabled tables, 32 indexes and zero direct client policies. The anonymous, authenticated and worker grants and both default-off simulation flags matched the expected settings. Existing SQL concurrency and reservation checks passed. Cloud CONNECT HTTP 403 and missing credential bindings prevented a hosted migration or Advisor run. See [the rollout](SUPABASE-DEV-ROLLOUT.md) for the hosted checks.
