# PCGH NetBridge recovery

- Repository https://github.com/PCGHub/NetBridge
- Branch https://github.com/PCGHub/NetBridge/tree/feat/netbridge-foundation
- Draft PR https://github.com/PCGHub/NetBridge/pull/1
- Verified application commit and pushed tip before this recovery update `998f1fcff44f741d4f8c5b269efeda1763d44062`. Use `git ls-remote origin refs/heads/feat/netbridge-foundation` for the current branch SHA. Workspace `/workspace/NetBridge`.

## Hosted baseline

The project owner reports that NetBridge Dev (`gtszgdefljhplzeikewa`, eu-west-1, PostgreSQL 17.12) has applied all six baseline migrations and passed the hosted catalog checks. The 21 private tables have RLS, the catalog has 32 indexes, the wallet starts at zero kobo, both simulation switches are off, and there are zero enabled live providers.

Do not reapply migrations 0001–0006. The timestamp-to-filename mapping is versioned in `supabase/hosted/netbridge-dev-migration-map.tsv`. Use [the staged CLI workflow](SUPABASE-DEV-ROLLOUT.md) to verify the remote rows and plan only the pending migrations. The workflow preserves existing history.

## Follow-up

Two new timestamped migrations are locally verified. The first adds 13 foreign-key indexes and removes direct client access to the RLS event helper while preserving automatic RLS. The second adds masked recipient reads, phone sync from confirmed Supabase Auth data, revocable consent and device labels. Local PostgreSQL and desktop/mobile Chromium fixture checks passed. SMS stays off by default and requires an approved sender and test plan.

Cloud CONNECT still returned HTTP 403 for the Supabase project and Management API. The scoped network grant is saved in the cloud draft, and this runtime has no Supabase operator credential binding. No follow-up migration, hosted Auth or SMTP change, advisor rerun, hosted reservation, or Vercel deployment was performed.

Next action: apply the saved network settings, grant authorized access to the dedicated project, run the read-only history check, and confirm the staged dry run lists only the approved new migrations. Then refresh both advisors and run [hosted acceptance](AUTH-ACCEPTANCE.md) in the protected preview. Vercel project and GitHub App access still need confirmation. See [validation](TEST-REPORT.md) and [outstanding work](OUTSTANDING.md).
