# NetBridge Dev rollout

The approved project is **NetBridge Dev**, project ref `gtszgdefljhplzeikewa`. Its configured project URL is `https://gtszgdefljhplzeikewa.supabase.co`. Confirm the project ref before each dashboard or CLI operation. The rollout requires no provider credentials or paid infrastructure.

## Access

The Codex Cloud proxy denied CONNECT to the project endpoint, Supabase Management API and dashboard with HTTP 403. No Supabase credential binding was present. The configuration draft proposes HTTPS access to `gtszgdefljhplzeikewa.supabase.co`, `api.supabase.com` and `supabase.com` and the nonsecret `NEXT_PUBLIC_SUPABASE_URL`. Review and save the draft in the environment settings, then apply the supported runtime update. Publication is separate.

For hosted work, grant access to NetBridge Dev to an operator who can run SQL, view Security and Performance Advisors, and edit Auth settings. If using a shell, use the official Supabase CLI from an approved terminal. Authenticate interactively with `supabase login`, or use a scoped identity through a secured credential binding where available. Keep database authentication in the CLI prompt or secure connection configuration. Never paste access tokens, database passwords, service-role keys or SMTP credentials into chat. A publishable key permits application Auth access and cannot authorize migrations or advisors.

## Existing hosted migration history

The project owner reports that the six original migrations were applied unchanged, in order, through the Supabase integration on PostgreSQL 17.12 in eu-west-1. The hosted version numbers are recorded in [the migration map](supabase/hosted/netbridge-dev-migration-map.tsv). The baseline verify script passed with 21 RLS-enabled tables and 32 indexes. The two simulation switches are off, the wallet has zero kobo, and there are zero enabled live providers.

**Never replay migrations 0001–0006 on this project or run a CLI push from the repository workdir.** To reconcile the filename and history mismatch without changing hosted history:

1. Confirm the selected project and run [the read-only history check](supabase/checks/netbridge-dev-history.sql). Require all six exact name/version matches, inspect recorded statements against the repository where available, and review any other history rows before proceeding.
2. Run the staging script from the repository. It copies the original six SQL files using the exact hosted timestamps, adds new timestamped migrations and leaves repository files and hosted history intact.

   ```sh
   stage="$(bash scripts/stage-netbridge-dev-migrations.sh)"
   cd "$stage"
   supabase init
   supabase link --project-ref gtszgdefljhplzeikewa
   supabase migration list --linked
   supabase db push --linked --dry-run
   ```

3. Confirm the dry run lists only the approved follow-up migrations. If it lists any baseline migration or an unexpected version, stop and compare history with the recorded SQL. Once the plan is confirmed, use `supabase db push --linked` from the same staged workdir. No repair or replay is needed for the reported mapping.
4. Refresh the Security and Performance Advisors and run [the advisor follow-up check](supabase/checks/advisor-hardening.sql). The new migration restricts direct execution of the managed RLS helper, preserves its event trigger, adds foreign-key indexes, and keeps the required queue, lookup and settlement indexes. The private RLS tables intentionally have no direct client policies. Review the authenticated security-definer RPC findings as deliberate app entry points with restricted grants and fixed search paths.

## Auth, SMTP and application

Configure the approved SMTP provider in the NetBridge Dev Auth dashboard, with an authorized sender address and sender domain. Use a stable protected preview origin as the Auth Site URL, allow only its exact `/auth/confirm` callback, enable email confirmations and configure the confirmation and recovery templates in [DEPLOYMENT.md](DEPLOYMENT.md). Use dedicated inboxes for email acceptance and a separate authenticator for the admin test account.

In the **Preview** scope set `NEXT_PUBLIC_SUPABASE_URL`, the project's `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NETBRIDGE_APP_ORIGIN`. Keep `NETBRIDGE_SIMULATION_ONLY=true` and `NETBRIDGE_ENABLE_SPONSORSHIP_WRITES=false` during Auth acceptance. Run [AUTH-ACCEPTANCE.md](AUTH-ACCEPTANCE.md) for registration, confirmation, login, recovery, session persistence and step-up. Continue with capped simulated reservations only after those tests pass. Use dedicated eligible test users and record only redacted evidence. Switch off both database wallet flags at the end of testing.

For Vercel, obtain project and preview deployment access on the intended team, and ensure its GitHub App can access `PCGHub/NetBridge`. Follow the protected Preview setup in [DEPLOYMENT.md](DEPLOYMENT.md). The reported baseline rollout is complete. The staged CLI history plan, advisor follow-up, real email and authentication, hosted reservations and a preview URL still require access.

## Phone, consent, devices and worker acceptance

The account controls follow-up uses Supabase's verified phone-change flow. Keep `NETBRIDGE_ENABLE_PHONE_OTP=false` until the independent project has an approved SMS provider, test recipients, and authorization for any message charges. Enable the flag in the protected Preview scope only. Enable and verify Supabase phone-change SMS configuration in NetBridge Dev. Use a dedicated Nigerian test number, verify an invalid code is rejected, then verify a valid code. The dashboard should display only the last four digits. A hosted SMS test has yet to run.

Opt in with the verified number and check the 30-day expiry. Revoke consent and confirm a **new** reservation is denied. Changing to another verified phone revokes consent for the previous number when the app syncs the updated number. Device labels are user-managed records and do not attest hardware or revoke sessions. Add and remove a label in one test account and confirm it never appears in the other.

Run the simulation worker under an approved supervisor with a dedicated database login and the worker role. Use a bounded restart delay on exit, a health signal for the last successful poll, and a single protected test queue. Verify a reserved order is processed after a restart. Unknown orders require an operator decision and are excluded from worker dispatch. On an isolated simulation fixture, record the synthetic outcome before an authorized operator uses the existing private settlement routine. Verify only one capture or release, then restore funding and both enablement switches to their prior state. Confirm a stopped or unauthorized worker cannot create, settle, or redispatch allocations.
