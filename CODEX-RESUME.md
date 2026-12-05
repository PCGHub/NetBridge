# PCGH NetBridge recovery

- Repository https://github.com/PCGHub/NetBridge
- Branch https://github.com/PCGHub/NetBridge/tree/feat/netbridge-foundation
- Draft PR https://github.com/PCGHub/NetBridge/pull/1
- Latest application commit `998f1fcff44f741d4f8c5b269efeda1763d44062`. Use `git ls-remote origin refs/heads/feat/netbridge-foundation` for the current pushed branch SHA. Workspace `/workspace/NetBridge`.

## Hosted state

The [verified rollout comment](https://github.com/PCGHub/NetBridge/pull/1#issuecomment-7441394789) records eight applied migrations in NetBridge Dev (`gtszgdefljhplzeikewa`, eu-west-1, PostgreSQL 17.12). Hosted checks returned 21 private RLS tables, 45 indexes, zero direct client policies, restricted worker/RPC permissions, and no missing foreign-key indexes. Both simulation switches are off, the wallet is at zero kobo and no live provider is enabled.

Do not reapply any of the eight migrations. The staging map includes the follow-ups under hosted versions `20261205163203` and `20261205163205`. Use [the staged workflow](SUPABASE-DEV-ROLLOUT.md) from an isolated directory. At this checkpoint the linked dry run should be empty. Avoid direct pushes from the repository and leave migration history intact.
Supabase CLI 2.75.0 matched all eight versions in a disposable history fixture and produced an empty dry run. A control dry run planned only a temporary future migration. The linked NetBridge Dev check is still pending.

## Resume

Cloud CONNECT still returns HTTP 403 for the project and Management API. This runtime has no Supabase operator binding or Vercel access. Apply the saved cloud access settings and obtain authorized NetBridge Dev operator access. Run the read-only history check and an isolated linked CLI dry run before any future database push. Then configure approved SMTP and run [hosted authentication acceptance](AUTH-ACCEPTANCE.md) in a protected Preview deployment. SMS and simulated purchases remain disabled by default. No Vercel preview URL is available. See [outstanding work](OUTSTANDING.md) and [test results](TEST-REPORT.md).
