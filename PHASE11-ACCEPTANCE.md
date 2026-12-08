# Phase 11 — Independent Preview acceptance

## 11A verified baseline
On 2026-12-08, Vercel deployment dpl_6WUomudBA57mvipenwsAGkA8SHDL was READY, non-production, exact commit f61c4375147af5847624901acb5ad422217e2b6f. Immutable URL: https://pcgh-netbridge-ra95h6jlw-pcgrowthhub-2263s-projects.vercel.app
Push CI 47992544453 and PR CI 47992552636 passed all verification steps. PR #1 remains open and unmerged.
Preview environment metadata confirms Auth URL/publishable key, app origin, simulation and sponsorship switch names, sandbox provider credential names and LiveKit credential names. Values were not decrypted or verified. No managed activation or cleanup enablement variables were listed. Metadata alone does not prove runtime safety or credential validity. No configuration changes made.

## 11B–11E operator acceptance (pending)
Use the immutable baseline above, authorized Vercel access and existing confirmed test accounts. Record commit, date, device/browser and pass/fail/blocked for each case. Do not record credentials, tokens, phone numbers or personal data.
1. Regular account: sign in, refresh, verify session and own dashboard, sign out and confirm protected route redirects. New registration/email delivery remains a separate test if authorized.
2. Regular account: /admin and /admin/commercial must deny access. Administrator: verify MFA step-up then access both pages.
3. Administration: observe wallet and reservation status, expected off; do not toggle switches or press shutdown. Provider diagnostics: read-only sandbox catalogue, expected writes disabled. If unexpected enabled status appears, stop and report.
4. Dashboard: run connectivity probe; disconnect existing internet for ten seconds then restore and confirm fresh synchronization without refresh. No claim of zero balance.
5. Allocation laboratory: inspect eligible, unknown, insufficient budget, duplicate, revoked and expired scenarios. These are static expected outcomes, not hosted settlement proof. Do not submit purchase or reservation requests.
6. Commercial laboratory: reset assumptions, select 1,000 registered, expect 100 paying, NGN100000 revenue, NGN67800 expenditure and NGN32200 contribution. Select all six populations; verify changes and mobile layout. No billing.
7. Physical tests: confirm manual worksheet, blocked carrier cases and local export. Audio if unavailable remains blocked. No activation.

## 11F release gate
Baseline CI confirms npm install/audit, typecheck, workspace/lab/commercial tests, disposable PostgreSQL, Docker cleanup, build and LiveKit browser wrapper. Optional Phase 10 load measurements are reported in PHASE10-COMMERCIAL.md, not rerun in this review.
Protected hosted application acceptance remains pending operator evidence. Record any failures; fix on development branch and repeat relevant CI and acceptance on the exact new build.
Do not enable sponsorship, hosted migrations, managed audio, SMS, worker deployment, paid infrastructure or production. Prior blocked migration remains blocked. Physical carrier proof and actual pricing are separate outstanding gates. Phase 12 requires separate explicit approval.
