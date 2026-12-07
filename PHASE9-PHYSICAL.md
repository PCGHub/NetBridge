# Phase 9 — Physical proof of concept

## 9A: Manual acceptance framework
Authenticated /physical-tests worksheet records device/browser, build identifier, manually observed outcomes, elapsed seconds and redacted notes. Export is local JSON only; no server persistence or automated certification. Reload clears entries. Carrier cases remain explicitly blocked. No wallet, provider, database or audio admission changes.

## 9B–9C: Existing-connectivity tests
Use two physical smartphones where available, separate confirmed test accounts, and the same verified Preview build. Laptop/phone tests are preliminary, not two-smartphone acceptance. Verify normal online invitations, explicit acceptance, cancellation and stale-state recovery. Audio tests require authorized available admission. Record both directions, actual audible speech, interruption duration and recovery. Repeat at least three times per condition; report individual values and median, not a guaranteed SLA. For Wi-Fi/mobile switching use existing authorized connectivity and record actual connection type manually. Weak network and loss must be measured, not inferred from browser throttling. Do not change activation flags or spend sponsorship funds.

## 9D–9E: Carrier-dependent tests
Incoming zero-data, outgoing zero-data and both-zero-data are separate gates. Require trusted carrier balance evidence, verified recipient consent, confirmed unrestricted bundle and offline provisioning, approved transaction budget and authorized hosted schema/worker. Outgoing offline initiation additionally requires a legitimate supported bootstrap channel; an offline browser cannot send an internet request. Record carrier registration, Wi-Fi disabled, before/after balance, transaction reference redacted, actual activation, authenticated presence, explicit acceptance, two-way audio and airtime/budget effects. No trial is authorized by this document.

## 9F: Technical handoff
Reuse Phase 8D tests. Codex should add focused disposable regression for the worksheet and investigate initial audio admission latency (10 s reported including navigation and joins), throttled recovery (3.492–3.861 s reported), sustained transport consumption and real controlled packet loss. Separate setup from media latency, measure multiple trials and report failures. Do not weaken admission or financial controls to meet targets. No hosted migrations, purchases, SMS, paid resources, production or VoiceBridge changes.

## Acceptance
Phase 8E documentation commit 89fec26 passed push CI 47885650637 and PR CI 47885668929. Phase 9 physical outcomes remain untested until operator evidence is supplied. A manually marked pass is not independent verification. Track blocked cases separately and never infer zero data from offline status.
