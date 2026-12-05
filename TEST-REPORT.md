# Foundation validation

- Clean npm installation from the lockfile, Next.js route type generation, workspace type checking, and optimized production build passed on Node.js 24.
- All 13 Node tests passed. They exercise connectivity advice, sponsorship budget and shutdown policy, transaction state rules, input validation, simulated provider outcomes, and concurrent idempotency.
- The production server returned the simulation-only homepage and disabled sponsorship button. Runtime checks covered all seven API routes. The catalogue and connectivity status returned 200, eligibility and transaction access returned 401, and sponsorship requests, diagnostics ingestion, and webhooks returned 503. Sponsorship remained disabled even with write-enabling environment values during the local smoke test.
- The migration applied to disposable PostgreSQL 17 with a minimal Supabase auth schema and roles. All 16 NetBridge tables had row-level security enabled and denied client table privileges. Hosted Supabase behavior remains unverified.
- The npm audit reported zero known vulnerabilities in the installed dependency tree. The GitHub Actions workflow passed actionlint.
- Browser hydration, live providers, and physical device testing remain outside the verified foundation.
