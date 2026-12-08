# NetBridge preview

The standalone simulation builds on Node.js 24 from the repository root:

```sh
npm ci
npm audit --audit-level=moderate
npm run typecheck
npm test
npm run test:labs
python3 -B -m unittest discover -s labs/commercial
bash supabase/tests/run-local.sh
npm run build
bash tests/browser/run-local.sh
```

The database test starts an isolated PostgreSQL 17 container with no network. The browser test uses loopback ports 3401 and 3900 and a synthetic auth server. Set `NETBRIDGE_CHROMIUM` to an installed Chromium or Chrome binary if it is not at `/usr/bin/chromium`.

## Vercel preview configuration

1. In team `pcgrowthhub-2263s-projects`, use a confirmed independent NetBridge project named `pcgh-netbridge` and connect `PCGHub/NetBridge`. Ask a Vercel team member with project import and preview deployment permission to confirm project access. The Vercel GitHub App must have access to PCGHub/NetBridge. If no independent project exists, obtain approval before creating it.
2. Select Next.js and Node.js 24.x. Set Root Directory to `apps/web` and enable inclusion of monorepo source outside that directory. Use `cd ../.. && npm ci` for Install and `cd ../.. && npm run build` for Build. Use the default Next.js output directory.
3. In the Preview environment only, use `NETBRIDGE_SIMULATION_ONLY=true` and `NETBRIDGE_ENABLE_SPONSORSHIP_WRITES=false`. Keep the preview on `feat/netbridge-foundation` with Deployment Protection. Select a Preview deployment.
4. Verify the deployment by checking the homepage, probe nonce echo, simulated catalogue, and HTTP 503 sponsorship rejection. Record the deployment ID and commit from Vercel. No Vercel deployment was created in this session.

## Optional account preview

Leave account configuration blank for a simulation-only preview. For an account-enabled preview, use an independently approved NetBridge Supabase project and a stable HTTPS preview origin.

- Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NETBRIDGE_APP_ORIGIN`. This web app accepts publishable keys only. It does not require a Supabase service role key.
- Enable email confirmations. Set Site URL to the exact preview origin and allowlist its `/auth/confirm` URL. In the confirmation template use `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`, and use the same form with `type=recovery` in the recovery template. Configure approved SMTP and test delivery with dedicated test accounts.
- The admin route requires verified Supabase `app_metadata.role = admin` assigned by a privileged operator and an AAL2 session. The admin UI supports TOTP enrollment and step-up. No browser route grants roles.
- Apply migrations only to the dedicated project after review. Raw wallet and financial routines remain owner-only. The authenticated reservation RPC has a separate, default-off database switch.

## Simulated queue worker

Migrations create the no-login `netbridge_simulation_worker` role. In an approved independent database, grant membership only to a dedicated login with secure credential injection. Use libpq variables `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` and `PGPASSFILE` as appropriate. Set `NETBRIDGE_SIMULATION_WORKER_ENABLED=true` and run `bash scripts/run-simulation-worker.sh --once` to check access. Remove `--once` under a process supervisor to poll. The wallet is disabled by default. The worker cannot reserve or resolve unknown orders and does not contact a provider. Leave it off until an operator has configured the dedicated simulation wallet.

## Authenticate simulation in disposable infrastructure

1. Use the disposable PostgreSQL and browser fixtures. The Phase 12 Vercel release blocks reservation HTTP writes, sandbox purchases and sandbox requery regardless of opt-in application flags. Use [hosted auth acceptance](AUTH-ACCEPTANCE.md) for read-only hosted authentication checks.
2. The operator must configure a capped **simulated** wallet, eligible test accounts and verified self-owned recipients with explicit, recorded consent expiry. To revoke consent, set the recipient record's revoked_at. The API does not accept recipient identifiers, consent claims, amounts or simulation outcomes from browser clients.
3. Enable the approved wallet and its database api_enabled column. This is the authoritative switch for both the web API and the authenticated Supabase RPC. Set NETBRIDGE_SIMULATION_ONLY=true and NETBRIDGE_ENABLE_SPONSORSHIP_WRITES=true in the disposable fixture to expose the HTTP path.
4. Send a same-origin POST to /api/v1/sponsorship/request with Content-Type application/json, an Idempotency-Key of 16–128 URL-safe letters, digits, underscores or hyphens, and a JSON body containing only productId. Supported fixture products are sim-mtn-100 and sim-glo-100. Accepted requests return 202 and a synthetic reservation. Clients should reuse the key after a transient failure.
5. To stop new reservations everywhere, disable api_enabled in the database. Disable enabled as well to stop the worker. Removing the web flag alone disables only the Next.js route. The authenticated RPC enforces verified email, self-owned verified recipient, active consent, eligibility, rate limits, and the transactional wallet checks even when called directly.

For the approved NetBridge Dev project, use the [project-specific rollout](SUPABASE-DEV-ROLLOUT.md) for access, migrations, catalog and advisor checks.

### Verify a protected preview

After the approved Preview deployment is available, run `node scripts/check-protected-preview.mjs https://<preview-origin>` with Node.js 24. If Deployment Protection blocks this check, supply the Vercel project's approved automation bypass token using the secure `NETBRIDGE_VERCEL_PREVIEW_BYPASS` binding. The check sends it only to the specified HTTPS origin and rejects redirects. It verifies the simulation homepage, nonce probe and the default-off response to an anonymous sponsorship request. Run the separate hosted Auth runbook with disposable test accounts.
