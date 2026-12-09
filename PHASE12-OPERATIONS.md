# NetBridge release and incident runbook

Scope this runbook to the independent NetBridge project, the protected development-branch Preview, and disposable tests. The owner must separately authorize changes to hosted databases, provider funding, paid infrastructure and production.

## Recovery and rollback

1. For a future authorized backup, confirm the exact project and the actual Supabase backup/PITR availability and retention. Record migration history, Auth template and redirect configuration, release SHA, and a timestamp. Store exports encrypted with least-privilege access and a documented retention period. Keep credentials in separately managed bindings.
2. Restore only to an empty approved recovery environment. Recreate required platform roles and Auth dependencies using supported Supabase procedures. Restore schema, then authorized data. Verify migration mapping, role grants, RLS, audit records, ledger consistency, and disabled switches before issuing recovery traffic. Do not restore a raw disposable Auth schema into Supabase.
3. For an app regression, identify the exact last accepted Preview commit and deployment. Redeploy or revert on the same development branch using the Preview target and confirm deployment protection and the commit check. Re-run denial, auth and read-only financial checks. Keep protection and all off switches in place. A code rollback does not roll back or repair database schema or provider transactions.

## Incidents and financial shutdown

1. Record UTC time, release SHA, request IDs and the symptom. Keep tokens, phone numbers, provider credentials and raw payloads out of the incident record. Identify an incident lead and the authorized database/provider operators.
2. If unauthorized allocation is suspected and shutdown is authorized, use **Financial controls → Emergency simulation shutdown** with AAL2. Verify call activation, simulation wallet and reservation API are disabled. The application shutdown and Vercel gates cover different paths. Verify the database switches separately, including direct RPC and automatic allocation. Preserve audit records and holds.
3. If a provider times out, pause submissions. Preserve the original reference, reserved amount and vendor evidence. When separately authorized, requery the original reference and inspect ledger state. Do not make a replacement purchase for an uncertain order. Reconcile each hold with an approved terminal outcome before re-opening an acceptance window.
4. If media termination fails, confirm worker health and pending cleanup age. Use the authorized operator recovery path and verify eventual room removal and token replay denial. Keep hosted managed activation disabled pending worker and schema approval.

## Monitoring and controlled pilot

- Monitor preview readiness, Auth errors and MFA failures, reservation denials, queue age, unknown-order counts and value, cleared holds, ledger imbalances, provider timeouts, cleanup lease/heartbeat, and room termination failures. Alert immediately on enabling a blocked switch, ledger imbalance, or suspected data leakage. Use sustained error-rate and queue-age alerts after an approved baseline is collected.
- Start with a read-only protected pilot using approved test accounts. Verify both roles on desktop and mobile, recorded consent and device management, and connectivity recovery over existing internet. Run allocation, shutdown, provider failure and media load in disposable infrastructure.
- A carrier pilot needs documented provider terms, funded cap and operator approval, test SIMs, independently verified balances and consent, a supervised shutdown plan, and authorized schema/worker configuration. Use two devices and separately record incoming and outgoing zero-data outcomes. Preview acceptance does not establish carrier delivery.
- Production approval requires independent security review of pending migrations, confirmed backup and restore, hosted switch and advisor evidence, sustained load and cost evidence, carrier proof, a duty roster, and explicit release authorization. No merge or production deployment is included.
