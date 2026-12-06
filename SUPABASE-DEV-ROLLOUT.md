# NetBridge Dev rollout

The approved project is **NetBridge Dev**, project ref `gtszgdefljhplzeikewa`. Its configured project URL is `https://gtszgdefljhplzeikewa.supabase.co`. Confirm the project ref before each dashboard or CLI operation. The rollout requires no provider credentials or paid infrastructure.

## Access

The Codex Cloud proxy denied CONNECT to the project endpoint, Supabase Management API and dashboard with HTTP 403. No Supabase credential binding was present. The configuration draft proposes HTTPS access to `gtszgdefljhplzeikewa.supabase.co`, `api.supabase.com` and `supabase.com` and the nonsecret `NEXT_PUBLIC_SUPABASE_URL`. Review and save the draft in the environment settings, then apply the supported runtime update. Publication is separate.

For hosted work, grant access to NetBridge Dev to an operator who can run SQL, view Security and Performance Advisors, and edit Auth settings. If using a shell, use the official Supabase CLI from an approved terminal. Authenticate interactively with `supabase login`, or use a scoped identity through a secured credential binding where available. Keep database authentication in the CLI prompt or secure connection configuration. Never paste access tokens, database passwords, service-role keys or SMTP credentials into chat. A publishable key permits application Auth access and cannot authorize migrations or advisors.

## Existing hosted migration history

NetBridge Dev has 11 reported applied migrations. The [PR history](https://github.com/PCGHub/NetBridge/pull/1) confirms VTpass source `20261205215000_vtpass_sandbox_acceptance` was applied unchanged as hosted version `20261205231004`. The previous 10 migrations must remain untouched.

**Do not replay applied migrations or run a CLI push from the repository workdir.** The checked-in [map](supabase/hosted/netbridge-dev-migration-map.tsv) records the nine known mappings. The two communication versions must come from the read-only hosted history query. Staging refuses to infer them from filenames or put them in the pending plan.

1. Run [the history SQL](supabase/checks/netbridge-dev-history.sql) against NetBridge Dev. Confirm the nine recorded names and versions and export the final two communication rows into a headerless, tab-separated file.
2. From the repository root stage into a fresh isolated directory:

   ```sh
   stage="$(bash scripts/stage-netbridge-dev-migrations.sh /secure/path/netbridge-communication-history.tsv)"
   cd "$stage"
   supabase init
   supabase link --project-ref gtszgdefljhplzeikewa
   supabase migration list --linked
   supabase db push --linked --dry-run
   ```

3. The plan may list only the new, separately reviewed Phase 5B migration. If any of the 11 applied migrations appears, stop. Review history and the SQL with the operator, leaving the remote migration ledger intact.

## Auth, SMTP and application

Configure the approved SMTP provider in the NetBridge Dev Auth dashboard, with an authorized sender address and sender domain. Use a stable protected preview origin as the Auth Site URL, allow only its exact `/auth/confirm` callback, enable email confirmations and configure the confirmation and recovery templates in [DEPLOYMENT.md](DEPLOYMENT.md). Use dedicated inboxes for email acceptance and a separate authenticator for the admin test account.

In the **Preview** scope set `NEXT_PUBLIC_SUPABASE_URL`, the project's `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NETBRIDGE_APP_ORIGIN`. Keep `NETBRIDGE_SIMULATION_ONLY=true` and `NETBRIDGE_ENABLE_SPONSORSHIP_WRITES=false` during Auth acceptance. Run [AUTH-ACCEPTANCE.md](AUTH-ACCEPTANCE.md) for registration, confirmation, login, recovery, session persistence and step-up. Continue with capped simulated reservations only after those tests pass. Use dedicated eligible test users and record only redacted evidence. Switch off both database wallet flags at the end of testing.

For Vercel, obtain project and preview deployment access on the intended team, and ensure its GitHub App can access `PCGHub/NetBridge`. Follow the protected Preview setup in [DEPLOYMENT.md](DEPLOYMENT.md). The baseline and two advisor/account follow-up migrations are reported complete. The linked CLI dry run, real email and authentication, hosted reservations and a preview URL still require access.

## Phone, consent, devices and worker acceptance

The account controls follow-up uses Supabase's verified phone-change flow. Keep `NETBRIDGE_ENABLE_PHONE_OTP=false` until the independent project has an approved SMS provider, test recipients, and authorization for any message charges. Enable the flag in the protected Preview scope only. Enable and verify Supabase phone-change SMS configuration in NetBridge Dev. Use a dedicated Nigerian test number, verify an invalid code is rejected, then verify a valid code. The dashboard should display only the last four digits. A hosted SMS test has yet to run.

Opt in with the verified number and check the 30-day expiry. Revoke consent and confirm a **new** reservation is denied. Changing to another verified phone revokes consent for the previous number when the app syncs the updated number. Device labels are user-managed records and do not attest hardware or revoke sessions. Add and remove a label in one test account and confirm it never appears in the other.

Run the simulation worker under an approved supervisor with a dedicated database login and the worker role. Use a bounded restart delay on exit, a health signal for the last successful poll, and a single protected test queue. Verify a reserved order is processed after a restart. Unknown orders require an operator decision and are excluded from worker dispatch. On an isolated simulation fixture, record the synthetic outcome before an authorized operator uses the existing private settlement routine. Verify only one capture or release, then restore funding and both enablement switches to their prior state. Confirm a stopped or unauthorized worker cannot create, settle, or redispatch allocations.
