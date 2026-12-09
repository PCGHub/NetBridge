# Phase 8E — Acceptance and release gates

Baseline: 820c963c43e2f4b2c4d8fe8de269ee34b6415cbd. This is an evidence review, not a new execution of the tests.

## Verified CI evidence
Push run [47881317788](https://github.com/PCGHub/NetBridge/actions/runs/47881317788) and PR run [47881333957](https://github.com/PCGHub/NetBridge/actions/runs/47881333957) completed successfully. Individual steps for npm audit, typecheck, workspace tests, lab tests, commercial tests, disposable PostgreSQL, Docker cleanup, production build and LiveKit browser wrapper all succeeded. Detailed scenario coverage and timings are reported in TEST-REPORT.md and PHASE8D-BOOTSTRAP.md; those claims have not been independently reproduced in this review.

Vercel deployment dpl_7kfQobFTRYTfE9NoQyWozprDFobW was READY, target null (non-production), exact baseline commit. Protected URL: https://pcgh-netbridge-89b1ly8lj-pcgrowthhub-2263s-projects.vercel.app. Deployment metadata is not authenticated application acceptance.

## Acceptance gates
| Gate | Evidence/status |
| --- | --- |
| Disposable transaction and concurrency suite | CI pass |
| Disposable cleanup and audio suite | CI pass |
| Delayed/uncertain settlement and terminal invitation | Reported fixture coverage; CI pass |
| Initial audio connection | Reported 10 seconds including navigation and joins; optimization pending |
| Throttled recovery | Reported 3.492–3.861 seconds; exceeds 3-second target |
| Physical speech intelligibility and packet loss | Not established |
| Protected Preview login/dashboard | Manual acceptance pending |
| Hosted Phase 8D schema and managed room worker | Not activated; authorization/security gates remain |
| Carrier balance evidence and offline provisioning | External confirmation pending |
| Actual zero-data call | Not tested |

## Safe manual Preview checklist
Use existing confirmed test accounts only. No purchases, new consent enrollment, wallet enablement, migrations, SMS or activation flag changes.
1. Open protected Preview with authorized Vercel account; sign in to NetBridge.
2. Check dashboard and calls page on phone and laptop. Record layout, session recovery and any error.
3. With both devices already online, send one simulated invitation to the other test account. Verify status, explicit acceptance and cancellation where supported by hosted baseline. Do not expect local-only allocation behavior.
4. Disconnect one device for ten seconds and restore its existing internet. Verify stale state, disabled actions and fresh synchronization without replay. Record elapsed time.
5. Verify cancelled invitations do not expose the audio link. If managed admission is disabled, record audio test as blocked; do not enable it.
6. Check existing provider diagnostics read-only; record writes disabled. Do not submit a purchase.
Record date, commit, device/browser, expected/observed result, pass/fail/blocked and redacted screenshot. Never record tokens or secrets.

## Phase 9 preparation
README defines Phase 9 as physical proof of concept. Normal internet, weak internet and Wi-Fi/mobile switching may be assessed independently when the required hosted audio path is authorized and available. Actual zero-data incoming and outgoing tests are separate and blocked until carrier evidence, approved provider behavior and financial authorization exist. Do not infer zero balance from offline status. No paid resources or production deployment.

## Decision
Existing disposable CI evidence is accepted as a development gate, not commercial or hosted certification. Continue independent physical test preparation and performance investigation. Keep hosted activation and carrier proof open. No new Codex work is needed solely to duplicate the existing passing suites.
