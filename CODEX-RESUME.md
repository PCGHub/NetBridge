# PCGH NetBridge recovery

Current handoff: [Phase 12 release candidate and evidence](PHASE12-FINAL-REPORT.md).
The owner accepted Auth 8/8 and Phase 11 9/9 on `c24b0c7577090f3a87961b077a3752eadc7558c8`.
Treat the earlier checkpoints below as history. The next authorized step is
read-only protected Preview acceptance of the release candidate.

- Repository https://github.com/PCGHub/NetBridge
- Branch https://github.com/PCGHub/NetBridge/tree/feat/netbridge-foundation
- Draft PR https://github.com/PCGHub/NetBridge/pull/1
- Latest application commit `01275eb674fcbecef9168b1283c5835a9a205575`. Use `git ls-remote origin refs/heads/feat/netbridge-foundation` for the current pushed branch SHA. Workspace `/workspace/NetBridge`.

## Hosted state

The [verified rollout comment](https://github.com/PCGHub/NetBridge/pull/1#issuecomment-7441394789) records eight applied migrations in NetBridge Dev (`gtszgdefljhplzeikewa`, eu-west-1, PostgreSQL 17.12). Hosted checks returned 21 private RLS tables, 45 indexes, zero direct client policies, restricted worker/RPC permissions, and no missing foreign-key indexes. Both simulation switches are off, the wallet is at zero kobo and no live provider is enabled.

Do not reapply any of the eight migrations. The staging map includes the follow-ups under hosted versions `20261205163203` and `20261205163205`. Use [the staged workflow](SUPABASE-DEV-ROLLOUT.md) from an isolated directory. At this checkpoint the linked dry run should be empty. Avoid direct pushes from the repository and leave migration history intact.
Supabase CLI 2.75.0 matched all eight versions in a disposable history fixture and produced an empty dry run. A control dry run planned only a temporary future migration. The linked NetBridge Dev check is still pending.

## Communication checkpoint

Call activation and simulated sponsorship are now integrated at `/calls`. Local PostgreSQL verified idempotency, recipient presence and acceptance, cancellation, expiry, release of queued reservations, cross-account isolation and AAL2 shutdown. The mock VoiceBridge client is in NetBridge.

The independent local LiveKit lab exchanged audio between two Chromium sessions, measured positive transport bytes, disconnected both clients on cancellation and recorded usage. The direct peer loopback media path could not gather ICE candidates under the managed cloud browser policy. The automated direct loopback test runs by default where the browser permits it. The measurement policies are covered by unit tests, and desktop and mobile account and call fixtures passed. See [the lab runbook](COMMUNICATION-LAB.md).

The two new communications migrations are staged as pending after the eight hosted versions. No hosted changes were made. Real carrier activation, live purchases, server-enforced room removal, hosted WAN and reconnect measurements, and commercial billing remain open. ChatGPT owns hosted Vercel, Supabase and Auth infrastructure setup.

## VTpass Sandbox checkpoint

The admin diagnostics page at `/admin/providers` uses the server-side sandbox-only adapter. Fixture tests verified MTN, Glo, Airtel and 9mobile catalogue normalization, method-specific authentication, fixed test recipient, durable single-dispatch claim, capped wallet and requery-only settlement. Disposable PostgreSQL tests passed for the new candidate migration. The previous hosted migration map is unchanged.

Vercel deployment is triggered by the development branch. This cloud proxy denied VTpass documentation, the sandbox hostname and the Preview hostname with CONNECT HTTP 403. The four VTpass variables are reported configured in Vercel Preview only. Live catalogue and sandbox transaction evidence are pending. Writes default off and require the dedicated NetBridge Dev server binding and additional wallet switches and cap. No sandbox purchase was sent from this environment.

Exact next action: open `/admin/providers` in the protected development Preview with an approved administrator session and verify the live catalogue. Review the staged migration plan against the dedicated hosted history before applying only pending approved migrations. Then follow [the VTpass acceptance runbook](VTPASS-SANDBOX.md) for one capped test and requery. Keep live purchases disabled.

## Phase 5B checkpoint

The project owner reports four-network hosted catalogue success, the authorized administrator and Preview service binding configured, and 11 migrations applied. Phase 5B was implemented locally and pushed. Enrollment is isolated from SMS and verified phone records. It requires explicit consent and the designated AAL2 administrator. A single reviewed Airtel 25 MB quote at 4,999 kobo may consume one attempt from a maximum 5,000-kobo virtual window. The attempt stays consumed after failure or ledger release.

The migration at `supabase/migrations/20261205231500_vtpass_isolated_recipient.sql` is pending review and has not been applied remotely. The VTpass history map includes hosted version `20261205231004`. The other two already-applied communication mappings must be exported from hosted history before staging. An eleven-row disposable CLI rehearsal listed only the new Phase 5B migration. Linked hosted history and HTTP preview checks remain blocked by cloud proxy CONNECT 403.

Exact next action: obtain the two communication history rows using [the rollout](SUPABASE-DEV-ROLLOUT.md), rehearse the linked plan, then review and apply only Phase 5B through the approved operator. Verify consent enroll/revoke with writes off and record the exact Airtel quote code before separately approving any test.

## Phase 6 local automatic allocation

[Issue #2](https://github.com/PCGHub/NetBridge/issues/2) is implemented in the disposable database suite. The candidate SQL lives in `supabase/local-migrations` and is excluded from hosted staging. The simulation requires fresh explicit need, a known zero balance and a compatible unrestricted quote. Existing wallet, recipient, consent and ledger checks remain authoritative. The worker releases a reservation when evidence, quote or consent ceases to qualify. See [the simulation runbook](PHASE6-SIMULATION.md).

Next action: keep the hosted wallet, sponsorship API and provider switches off. Use the local fixture suite for Phase 6. Hosted Phase 5B authorization remains a separate task and has not been bypassed.
