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

1. In team `pcgrowthhub-2263s-projects`, use a confirmed independent NetBridge project named `pcgh-netbridge` and connect `PCGHub/NetBridge`. Verify access and any billing or project-creation approval before provisioning.
2. Select Next.js and Node.js 24.x. Set Root Directory to `apps/web` and enable inclusion of monorepo source outside that directory. Use `cd ../.. && npm ci` for Install and `cd ../.. && npm run build` for Build. Use the default Next.js output directory.
3. In the Preview environment only, use `NETBRIDGE_SIMULATION_ONLY=true` and `NETBRIDGE_ENABLE_SPONSORSHIP_WRITES=false`. Keep the preview on `feat/netbridge-foundation` with Deployment Protection. Select a Preview deployment.
4. Verify the deployment by checking the homepage, probe nonce echo, simulated catalogue, and HTTP 503 sponsorship rejection. Record the deployment ID and commit from Vercel. No Vercel deployment was created in this session.

## Optional account preview

Leave account configuration blank for a simulation-only preview. For an account-enabled preview, use an independently approved NetBridge Supabase project and a stable HTTPS preview origin.

- Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NETBRIDGE_APP_ORIGIN`. This web app accepts publishable keys only. It does not require a Supabase service role key.
- Enable email confirmations. Set Site URL to the exact preview origin and allowlist its `/auth/confirm` URL. In the confirmation template use `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`, and use the same form with `type=recovery` in the recovery template. Configure approved SMTP and test delivery with dedicated test accounts.
- The admin route requires verified Supabase `app_metadata.role = admin` assigned by a privileged operator and an AAL2 session. MFA enrollment and step-up UI are still pending. No browser route grants roles.
- Apply migrations only to the dedicated project after review. The simulation wallet and routines remain owner-only, even when accounts work.

## Simulated queue worker

Migrations create the no-login `netbridge_simulation_worker` role. In an approved independent database, grant membership only to a dedicated login with secure credential injection. Use libpq variables `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` and `PGPASSFILE` as appropriate. Set `NETBRIDGE_SIMULATION_WORKER_ENABLED=true` and run `bash scripts/run-simulation-worker.sh --once` to check access. Remove `--once` under a process supervisor to poll. The wallet is disabled by default. The worker cannot reserve or resolve unknown orders and does not contact a provider. Leave it off until an operator has configured the dedicated simulation wallet.
