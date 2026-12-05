# PCGH NetBridge recovery

- Repository https://github.com/PCGHub/NetBridge
- Branch https://github.com/PCGHub/NetBridge/tree/feat/netbridge-foundation
- Draft PR https://github.com/PCGHub/NetBridge/pull/1
- Latest application commit `9a29198d53a7992838216f8482c016667f432603`. Use `git ls-remote origin refs/heads/feat/netbridge-foundation` for the current pushed branch SHA. Workspace `/workspace/NetBridge`.

## Hosted state

The [verified rollout comment](https://github.com/PCGHub/NetBridge/pull/1#issuecomment-7441394789) records eight applied migrations in NetBridge Dev (`gtszgdefljhplzeikewa`, eu-west-1, PostgreSQL 17.12). Hosted checks returned 21 private RLS tables, 45 indexes, zero direct client policies, restricted worker/RPC permissions, and no missing foreign-key indexes. Both simulation switches are off, the wallet is at zero kobo and no live provider is enabled.

Do not reapply any of the eight migrations. The staging map includes the follow-ups under hosted versions `20261205163203` and `20261205163205`. Use [the staged workflow](SUPABASE-DEV-ROLLOUT.md) from an isolated directory. At this checkpoint the linked dry run should be empty. Avoid direct pushes from the repository and leave migration history intact.
Supabase CLI 2.75.0 matched all eight versions in a disposable history fixture and produced an empty dry run. A control dry run planned only a temporary future migration. The linked NetBridge Dev check is still pending.

## Communication checkpoint

Call activation and simulated sponsorship are now integrated at `/calls`. Local PostgreSQL verified idempotency, recipient presence and acceptance, cancellation, expiry, release of queued reservations, cross-account isolation and AAL2 shutdown. The mock VoiceBridge client is in NetBridge.

The independent local LiveKit lab exchanged audio between two Chromium sessions, measured positive transport bytes, disconnected both clients on cancellation and recorded usage. The direct peer loopback media path could not gather ICE candidates under the managed cloud browser policy. The automated direct loopback test runs by default where the browser permits it. The measurement policies are covered by unit tests, and desktop and mobile account and call fixtures passed. See [the lab runbook](COMMUNICATION-LAB.md).

The two new communications migrations are staged as pending after the eight hosted versions. No hosted changes were made. Real carrier activation, live purchases, server-enforced room removal, hosted WAN and reconnect measurements, and commercial billing remain open. ChatGPT owns hosted Vercel, Supabase and Auth infrastructure setup.

Exact next action: run the linked staging dry run through the authorized hosted operator and review only the two new communication migrations. For development, rerun `npm run build && bash tests/browser/run-livekit.sh` on a browser that permits direct ICE, then measure loss and reconnect behavior across two authorized test devices. Keep wallet and live provider switches off.
