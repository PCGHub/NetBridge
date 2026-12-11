# Ordinary-calling review evidence

The candidate is ready for independent review. Hosted application, worker
readiness and two-device acceptance still require authorization. The previous
reviewed commit was `b7efcf8c59fc407b05cf3a82eac17ae40216b251`.

## Deployment role and ownership

The original first failure was SQLSTATE `42501` at
`ALTER FUNCTION netbridge.terminate_calls_on_pause() OWNER TO netbridge_call_pause_owner`.
PostgreSQL requires the current function owner to be able to `SET ROLE` to
the destination owner. The destination owner also needs `CREATE` on the
function's schema during transfer. The deployment role `postgres` has
`CREATEROLE`, and PostgreSQL 17 initially gives it an administrative
membership with both `SET` and `INHERIT` disabled when it creates a role.
Authorized hosted SQL confirmed a non-superuser `postgres`, an empty
`createrole_self_grant` setting and no existing candidate roles.

Each transfer temporarily grants `SET TRUE, INHERIT FALSE` to the deployment
role and schema `CREATE` to the destination owner within the existing migration
transaction. The migration revokes both grants immediately after transfer.
The original admin-only membership remains. Catalog checks reject residual
effective memberships and schema `CREATE` privileges for the definer owners.

Hosted read-only checks confirmed that `postgres` can delegate schema
`CREATE` in `public` and `netbridge` and lacks grant options for Auth schema
usage and `auth.uid()`. The private `netbridge.call_claim_actor()` function
returns only `auth.uid()`. Its ACL admits the restricted claim owner, and the
claim still authorizes callers through verified call state and participant RLS.

| Migration version | Original SHA-256 | Corrected SHA-256 |
| --- | --- | --- |
| 20261206210000 | `84234e04a33a77fb1da804a0aed17142106b4bdecb5846374d88cfeba2b42270` | `7d119d60402cd1ffe9ec6a303c95f01bb530ba7e93bd22ea41e77309b99dd13f` |
| 20261207210000 | `5a428cb6f3210bc2fd8b57f043b17ac4704963cae725e5420346231b818e6317` | `665e7531428c6ee47f62dbd6674f87cc1580eea2dcfba2abc82c18f0886eccd5` |
| 20261209210000 | `94a558d9c3459642a95238870ff426e55d1e6f501de97771e246700465e2e269` | `5201dae7296e849890cf633538a752168cf5dea4886892550b79cdb0182067e9` |

The manifests use the LF bytes stored by Git. Check working-tree copies
with LF line endings on Windows.

## Cleanup permissions

Run `managed-call-security.sql` immediately after provisioning. It checks
the lease claim and terminal-room lookup. Run
`ordinary-call-control-security.sql` with `psql -f` after ordinary operations.
The same check then also requires heartbeat reporting. For stdin-based
runners, pass `-v ordinary_operations=true` with the managed-call check.
Both entry points require `-v cleanup_login=<dedicated-login>`.

The shared check verifies the dedicated login and its inherited-only grant,
definer owners, fixed search paths, restricted API grants, RLS and lack of
direct table or sequence rights. It rejects extra executable application
routines and grant options on the permitted RPCs. Rollback-only probes with
an extra executable function failed at both stages as expected.

## Recovery ACL comparison

The isolated Supabase image preconfigured public function defaults for
`anon`, `authenticated`, and `service_role`. Hosted public function defaults
contain only `postgres`. The dump creates each function before applying
its explicit source ACL and emits the source default ACL later in the file.
Its per-function statements revoke `PUBLIC` and grant the intended API role.
They leave extra grants inherited at local creation time in place.
A rollback-only probe created as `postgres` reproduced all three local default
grantees. Repeating that probe after the correction showed none of the three.
Function owners and definitions matched before the correction.

For a new isolated restore, execute `recover-public-rpc-acls.sql` as
`postgres` inside the restore transaction before `schema.sql`. Continue with
the existing restore role and ordering for the dump's schema, data and
history files. For an already-restored disposable copy of this baseline,
apply the same script as `postgres` with
`psql -X -v ON_ERROR_STOP=1 -v reconcile_existing=true --single-transaction -f`.
The original backup files require no edits.

All signatures below are in `public`. All nine are owned by `postgres`,
which is also the recorded grantor. Each listed API grant has grant option
false and was effective in the catalog. `PUBLIC` had no execute permission.
The owner retains effective execute and grant rights.

| Function signature | Hosted and corrected API role | Extra effective roles before correction |
| --- | --- | --- |
| `netbridge_call_action(text, uuid, uuid)` | authenticated | anon, service_role |
| `netbridge_call_state()` | authenticated | anon, service_role |
| `netbridge_communication_operations(boolean)` | authenticated | anon, service_role |
| `netbridge_recipient_controls()` | authenticated | anon, service_role |
| `netbridge_record_audio_lab(uuid, integer, bigint)` | authenticated | anon, service_role |
| `netbridge_request_simulation(text, text)` | authenticated | anon, service_role |
| `netbridge_simulation_account_summary()` | authenticated | anon, service_role |
| `netbridge_update_recipient_controls(text, uuid, text)` | authenticated | anon, service_role |
| `netbridge_vtpass_acceptance(text, uuid, uuid, uuid, text, bigint, text, text, integer)` | service_role | anon, authenticated |

The before/after comparison covered all 16 baseline NetBridge routines.
It compared owners, ACL grantors and grantees, grant options, effective
execute and grant permissions, and schema usage for the three API roles
and `postgres`. The corrected copy had zero differences.

## Local verification

- The corrected three-migration chain passed as `postgres` on two independent
  socket-only copies. It ended with 26 RLS-enabled tables, 28 validated
  NetBridge foreign keys with zero orphan references, 11 hosted history
  records and all financial switches off.
- The managed-call and ordinary-call SQL behavior suites passed. The
  ordinary-call fixture explicitly sets confirmed email timestamps.
- The two-session test observed resume waiting for the wallet lock, then
  returning `STALE` after emergency shutdown committed. Calling stayed
  paused, all financial switches stayed off and order, ledger and provider
  attempt counts stayed unchanged.
- Node 24 ran 95 in-scope regression tests with zero failures. Typecheck
  and the production build passed. The lockfile audit reported zero known
  vulnerabilities across 115 dependencies.
- Phase 5B and Phase 6 were outside the rehearsal chain. Hosted checks were
  read-only, and the Azure worker and physical call acceptance remain gated.
