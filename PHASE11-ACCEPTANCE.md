# Phase 11 — Independent Preview acceptance

## 11A verified baseline
On 2026-12-08, Vercel deployment dpl_6WUomudBA57mvipenwsAGkA8SHDL was READY, non-production, exact commit f61c4375147af5847624901acb5ad422217e2b6f. Immutable URL: https://pcgh-netbridge-ra95h6jlw-pcgrowthhub-2263s-projects.vercel.app
Push CI 47992544453 and PR CI 47992552636 passed all verification steps. PR #1 remains open and unmerged.
Preview environment metadata confirms Auth URL/publishable key, app origin, simulation and sponsorship switch names, sandbox provider credential names and LiveKit credential names. Values were not decrypted or verified. No managed activation or cleanup enablement variables were listed. Metadata alone does not prove runtime safety or credential validity. No configuration changes made.

## Confirmed operator acceptance

The project owner reported hosted authentication **8/8** and Phase 11 **9/9**
on accepted commit `c24b0c7577090f3a87961b077a3752eadc7558c8`. Administrator
controls and Financial controls both passed. The owner reported no final
observations and confirmed the protected Vercel Preview. These are operator
results, distinct from CI and disposable browser tests.

[Accepted protected Preview deployment](https://vercel.com/pcgrowthhub-2263s-projects/pcgh-netbridge/4y5bufcedQZ2V36NYr4zh5KazWFD)

## 11B–11E regression checklist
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
The operator accepted the follow-up baseline above. Repeat relevant checks on any release candidate before expanding access.
Do not enable sponsorship, hosted migrations, managed audio, SMS, worker deployment, paid infrastructure or production. Prior blocked migration remains blocked. Physical carrier proof and actual pricing are separate outstanding gates. Phase 12 requires separate explicit approval.

## Administrator and Financial controls follow-up

The previous sidebar target, `/admin#financial-controls`, had no matching section.
Use `/admin` for operational status and `/admin/financial` for simulation financial controls.

The source redirect chain is session refresh in the proxy (no redirect), then
account confirmation, server-controlled administrator role, and current AAL2.
The dashboard redirect is the role-denial branch. The layout only displays
navigation and can outlive the authentication state used to render it.
The reported hosted redirect could not be reproduced with a fresh authenticated
AAL2 fixture on the original authorization path. Protected pages now use the
same guard, navigation avoids prefetching authentication-dependent admin
redirects, and financial navigation returns to its requested page after MFA.

The financial screen uses the existing operations and self-service summary
RPCs. The operations RPC provides a global 30-day captured total, unknown
allocation count, and simulation switches. Transaction history is limited to
the signed-in account. The RPCs expose no global budget, spending-limit,
balance, reserved-total, or released-total read. Those fields display as
unavailable. No new grants or backend write capabilities are required.
Shutdown requires AAL2 in both the server action and database. Success is
shown only when the database confirms all three simulation switches are off.
The action does not control the separate VTpass sandbox application switch.

On the protected follow-up deployment, open **Admin overview** and **Financial
controls** via desktop and mobile navigation. Verify signed-out and regular
users are denied, AAL1 routes to MFA, and the enrolled administrator reaches
the requested page after verification. Record the final paths and switch
states. Leave hosted switches untouched and use the isolated tests to verify
the shutdown action. If the hosted redirect recurs, record the redirect
sequence and timestamp without including session data or credentials.
