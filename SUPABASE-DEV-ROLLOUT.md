# NetBridge Dev rollout

The approved project is **NetBridge Dev**, project ref `gtszgdefljhplzeikewa`. Its configured project URL is `https://gtszgdefljhplzeikewa.supabase.co`. Confirm the project ref before each dashboard or CLI operation. The rollout requires no provider credentials or paid infrastructure.

## Access

The Codex Cloud proxy denied CONNECT to the project endpoint, Supabase Management API and dashboard with HTTP 403. No Supabase credential binding was present. The configuration draft proposes HTTPS access to `gtszgdefljhplzeikewa.supabase.co`, `api.supabase.com` and `supabase.com` and the nonsecret `NEXT_PUBLIC_SUPABASE_URL`. Review and save the draft in the environment settings, then apply the supported runtime update. Publication is separate.

For hosted work, grant access to NetBridge Dev to an operator who can run SQL, view Security and Performance Advisors, and edit Auth settings. If using a shell, use the official Supabase CLI from an approved terminal. Authenticate interactively with `supabase login`, or use a scoped identity through a secured credential binding where available. Keep database authentication in the CLI prompt or secure connection configuration. Never paste access tokens, database passwords, service-role keys or SMTP credentials into chat. A publishable key permits application Auth access and cannot authorize migrations or advisors.

## Migration and catalog checks

1. In the dedicated project's SQL editor run [preflight.sql](supabase/checks/preflight.sql). Check PostgreSQL support, `pgcrypto`, `auth.users`, `auth.uid()`, and create privileges. Migration 0005 needs permission to create the no-login worker role. If the schema or worker role already exists, compare the migration history with the actual objects before applying anything.
2. From the repository root on the approved branch, run `supabase init` only if the local CLI requires an initialization file. Then run these commands:

   ```sh
   supabase link --project-ref gtszgdefljhplzeikewa
   supabase migration list --linked
   supabase db push --linked --dry-run
   supabase db push --linked
   supabase migration list --linked
   ```

   The plan for a fresh project must list only `0001` through `0006` in order. If history and actual objects disagree, reconcile their provenance before continuing. Preserve the existing migration files and avoid manually marking unapplied migrations as applied.
3. Run [verify.sql](supabase/checks/verify.sql) immediately after applying the migrations. It requires 21 private tables with RLS, no direct client access to those tables or internal functions, valid simulation indexes, restricted authenticated RPCs, and a worker role limited to processing. Both wallet switches must be off during this check.
4. Open the project's Security Advisor and Performance Advisor. Refresh both and record every NetBridge finding, severity, and disposition. For the two authenticated security-definer RPCs, verify their fixed search paths, caller identity checks, restricted grants, and intended exposure before deciding whether an advisor finding requires a code change. Review index feedback against observed queries before adding indexes. The local catalog checks do not constitute advisor results.

## Auth, SMTP and application

Configure the approved SMTP provider in the NetBridge Dev Auth dashboard, with an authorized sender address and sender domain. Use a stable protected preview origin as the Auth Site URL, allow only its exact `/auth/confirm` callback, enable email confirmations and configure the confirmation and recovery templates in [DEPLOYMENT.md](DEPLOYMENT.md). Use dedicated inboxes for email acceptance and a separate authenticator for the admin test account.

In the **Preview** scope set `NEXT_PUBLIC_SUPABASE_URL`, the project's `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NETBRIDGE_APP_ORIGIN`. Keep `NETBRIDGE_SIMULATION_ONLY=true` and `NETBRIDGE_ENABLE_SPONSORSHIP_WRITES=false` during Auth acceptance. Run [AUTH-ACCEPTANCE.md](AUTH-ACCEPTANCE.md) for registration, confirmation, login, recovery, session persistence and step-up. Continue with capped simulated reservations only after those tests pass. Use dedicated eligible test users and record only redacted evidence. Switch off both database wallet flags at the end of testing.

For Vercel, obtain project and preview deployment access on the intended team, and ensure its GitHub App can access `PCGHub/NetBridge`. Follow the protected Preview setup in [DEPLOYMENT.md](DEPLOYMENT.md). Hosted migration history, advisors, real email and authentication, hosted reservations and a preview URL remain to be verified.
