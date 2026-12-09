# Managed call rooms security review package

Review these two candidates in order. Both remain under `supabase/local-migrations/` and are excluded from hosted staging.

1. `20261206210000_managed_call_rooms.sql` defines the cleanup API role and narrowly scoped administrative pause trigger.
2. `20261207210000_call_room_provisioning.sql` adds participant-only room claims, the private cleanup lease, and the two worker RPCs.

From the repository root, use `sha256sum -c supabase/review/managed-call-rooms.sha256` to validate the reviewed SQL and catalog check. Run `bash supabase/tests/run-local.sh`, `bash tests/docker/call-cleanup.sh`, and the production build plus `bash tests/browser/run-livekit.sh` in a disposable environment.

## Effective privileges

| Principal | Capability |
| --- | --- |
| `authenticated` | Claim one active accepted call as its verified caller or recipient. The existing verified call-state RPC gates eligibility, and row policies constrain the subsequent locked claim. The claim records one audit event. |
| Dedicated cleanup login | Inherit the two cleanup RPCs through `netbridge_call_cleanup`. It cannot switch into the group role, access tables directly, administer calls, or run financial routines. Terminal lookup returns only supplied UUIDs for terminal calls while the login and process UUID own an unexpired lease. |
| Pause trigger owner | Read only call status timestamps and set cancellation timestamps. It has no participant-data or wallet grants. |
| Claim owner | Read and update selected call fields under participant RLS, call the verified state RPC, and insert the specific claim audit event. It has no direct grants on Auth or financial tables. |
| Lease and lookup owner | Read and set the singleton lease under forced RLS, and read terminal call IDs and status timestamps. |

The three definer owners are NOLOGIN and lack BYPASSRLS. Definer search paths put `pg_catalog` first and `pg_temp` last, with application objects schema-qualified. Each migration is transactional. Ownership reassignment uses temporary schema CREATE grants that are revoked before commit.

## Hosted review prerequisites

- Confirm the target is the dedicated NetBridge Dev project. Reconcile actual migration history with the prior review materials and obtain authorization for these two candidates. Do not replay existing migrations or add the candidates to normal hosted staging as a workaround.
- Rehearse against the approved hosted-equivalent role configuration. Verify that the authorized migration operator can create the roles, add internal RLS policies, grant execution to the existing verified call-state RPC, and reassign routine ownership. Inspect operator memberships on the three definer roles and remove temporary role-switch privileges after any approved rollout. Keep the definer roles unavailable to application logins.
- Provision a separate LOGIN with INHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION and NOBYPASSRLS. Its only role membership should be `GRANT netbridge_call_cleanup TO <login> WITH INHERIT TRUE, SET FALSE`. Bind its credential through the approved secret store and verify TLS with hostname validation. Confirm the host's PUBLIC and extension grants do not expose additional application data or privileged functions.
- After authorized application, run the catalog check as an authorized reviewer with `psql -X -v ON_ERROR_STOP=1 -v cleanup_login=<dedicated_login> -f supabase/checks/managed-call-security.sql` using the approved connection. The check is read-only. It checks effective grants, including column grants, and verifies membership, function owners and lease RLS. Review hosted grants on helper functions and other schemas independently.
- Keep managed admission and the worker disabled until database, Render and LiveKit Cloud approval and acceptance are complete. Hosted acceptance must still verify actual tenant claims, cleanup login permissions and TLS, forced disconnect, and provider token replay behavior.

A stolen cleanup login could hold or repeatedly reacquire the lease and query terminal state for known IDs while it owns the lease. A stolen LiveKit server key has separate provider privileges. Keep the credentials independent, restricted and monitored. This package leaves purchases, wallet gates and hosted service settings untouched.
