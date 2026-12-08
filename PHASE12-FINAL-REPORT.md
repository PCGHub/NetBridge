# PCGH NetBridge Phase 12 release candidate

## Decision

Ready for a protected, read-only Preview pilot subject to release-candidate
smoke checks. Production, funded carrier trials and any change to VoiceBridge
remain gated. The owner reported hosted Auth 8/8 and Phase 11 9/9 on
`c24b0c7577090f3a87961b077a3752eadc7558c8`, with no final observations.
Those are operator results on the accepted baseline.
[Acceptance evidence](PHASE11-ACCEPTANCE.md)

## Blueprint traceability

| README sections | Capability | Implementation and boundary |
| --- | --- | --- |
| 1–3, 5 | Independent affordable communication | Independent Next.js, TypeScript, PostgreSQL and Supabase architecture, protected Preview, local SFU and workers. Native radio control, production and large-scale capacity remain deferred. |
| 4A, 6, 13 | Connectivity and recovery | Dashboard probes reachability and adapts recommendations and audio. Fixture tests cover offline return. The browser cannot establish access from no physical pathway or reliably select a network. |
| 4B, 8, 11–12 | Sponsorship wallet and lifecycle | Disposable SQL exercises eligibility, verified ownership, consent, atomic reserves, duplicate defense, caps, cooldowns, uncertainty, captures and releases. Global wallet limits and balance are unavailable through the current UI RPC. Live funds, automated verified SMS enrollment and commercial fraud monitoring are gated. |
| 4C, 9–10, 18 | Incoming and outgoing zero-data activation | Incoming call fixture tests server-side allocation and simulated settlement before recipient presence and explicit acceptance. Preallocation, Wi-Fi, SMS, USSD and operator bootstrap require separate physical/operator evidence. |
| 4D, 8, 16–17 | Providers and integration API | VTpass sandbox catalogue contract and capped adapter are implemented, with original-reference requery. Public webhook intake returns disabled. No commercial provider or signed production callback is approved. Future VoiceBridge contract remains documentation and laboratory simulation. |
| 7, 13, 17 | Audio and laboratory | Managed LiveKit admission and cleanup, local WebRTC, experimental Opus and two-client instrumented tests. Browser metrics cannot certify physical intelligibility or cellular handover. |
| 12–15 | Auth, identity, operations and data access | Confirmed account, Google sign-in initiation, recovery, device and consent controls, AAL2 administrator and financial pages, RLS and scoped RPCs. Aggregate fraud and end-to-end hosted worker monitoring need approved data sources and operators. |
| 17 Phase 9 | Physical worksheet | Protected worksheet and JSON export tested on desktop and mobile. Manual observations are separate evidence. Actual carrier cases remain blocked. |
| 17 Phase 10 | Commercial model and scalability | Shared financial fixtures and six population scenarios. Disposable burst tests distinguish concurrent endpoints from registered users. Forecasts depend on quote, usage and subscription assumptions. |
| 17 Phases 11–12, 19–22 | Preview, handoff and future integration | Draft PR and protected branch deployment. Operational gates in the runbook. The original blueprint's cross-project integration remains deferred. |

## Integration and security

- Central Vercel application policy blocks reservation HTTP writes and both
  sandbox purchase and requery paths, even if application opt-in flags are set.
  Read-only catalogue and account views remain available. This policy relies on
  Vercel system deployment markers. It does not change database permissions or
  direct RPC behavior. Database wallet, API and automatic-allocation flags must
  remain off. The existing AAL2 emergency shutdown remains available.
- Reservation POST retains exact request-origin validation, a bounded JSON
  body, narrow product identifiers, verified identity, persistent SQL limits
  and transactional idempotency. Server actions use framework origin checking
  and privileged actions independently check identity and AAL2. Session
  recovery remains tied to the verified account session.
- The disposable database suite checks RLS, cross-account access, worker
  isolation, consent revocation and expiry, unknown outcomes, replay and
  concurrent allocation. Review of managed-room and Phase 5B hosted
  migrations still requires the authorized rollout process.

## Infrastructure

The independent branch deployment uses Vercel protection and the independent
NetBridge Dev project. Repository configuration expects Preview-scoped Auth
URL, publishable key and origin, optional VTpass sandbox credentials and
optional LiveKit server credentials. Keep sponsorship, sandbox writes, phone
OTP, managed rooms and worker activation flags off. The Render definition
specifies one cleanup worker, auto-deploy off, TLS verification and disabled
activation. No service was provisioned.

The rollout record reports 11 hosted database migrations, including the
timestamp-mapped VTpass migration, plus historical advisor findings. The
current hosted migration catalog, advisor output, environment scope and
effective database switches require an authorized read-only operator. This
session has no approved hosted database/management or Preview automation
binding. Use [NetBridge Dev rollout](SUPABASE-DEV-ROLLOUT.md) and the
[operations runbook](PHASE12-OPERATIONS.md). Do not replay or repair history
from the numbered filenames.

## Provider and commercial feasibility

The historical sandbox catalogue test covered MTN, Glo, Airtel and 9mobile.
The Airtel 25 MB / ₦49.99 value is a sandbox acceptance constraint. Fixture
prices and modeled fees are estimates. A fresh attempt to reach VTpass
documentation, BudPay documentation and MTN developer documentation failed
at the outbound CONNECT proxy with HTTP 403. Use
[provider evidence](PROVIDER-RESEARCH.md) for source references. Live bundle
sizes, expiry, platform pricing, minimum funding, KYC, rate limits, refunds,
commercial permissions and carrier delivery times require dated vendor terms.
Keep those inputs hypothetical in the [commercial model](PHASE10-COMMERCIAL.md)
until confirmed. A provider success response alone cannot establish usable
mobile internet or an audible two-way call.

## Pilot, ownership and release evidence

Begin with approved users on protected Preview and restrict hosted work to
read-only acceptance. Use disposable infrastructure to exercise transaction
and worker failures. Obtain carrier authorization, verified funding caps and
physical test SIMs before a separately approved carrier pilot. See
[operations and approval gates](PHASE12-OPERATIONS.md).

The release commit is the revision containing this report. Match its full SHA
against the GitHub check runs and the Vercel commit status before accepting
the branch alias. The draft PR remains unmerged.
[Draft PR checks](https://github.com/PCGHub/NetBridge/pull/1/checks) ·
[Protected Preview](https://pcgh-netbridge-git-feat-netbr-956d91-pcgrowthhub-2263s-projects.vercel.app/)

## Local test and recovery evidence

- Typecheck passed. Workspace passed 31 tests, laboratory passed 70, and
  Python commercial passed seven. npm audit reported zero known vulnerabilities.
- Disposable PostgreSQL and Docker worker suites passed. Concurrent
  invitations preserved one reserve and one capture. The worker verified
  single lease, failure recovery, health events and SIGTERM lease release.
- A custom-format PostgreSQL 17 backup restored into an empty database on the
  isolated fixture cluster. The restored `netbridge` schema had 29 RLS-enabled
  tables, and wallet and reservation were disabled. A hosted backup or PITR
  procedure has not been exercised.
- Recovery and desktop/mobile browser suites passed in the disposable fixture.
  Direct peer loopback ICE was unavailable in the managed browser. The
  two-client SFU run independently verified bidirectional RTP.
- In the single controlled phase-regression run, acceptance to bidirectional
  audio took 5.668 s versus Phase 9's 4.168 s. Join-to-RTP took 2.753/2.751 s
  versus its 2.258 s median. Normal recovery took 2.311/2.605 s. Weak recovery
  took 3.724/3.764 s with 45 of 459 TCP media frames dropped and sampled
  inbound RTP loss of 17.5%/20.3%. The weak path exceeded the three-second
  target. These are single-fixture observations.
- Over 10.027 s, transport was 31.0 and 31.5 kb/s by endpoint (about 0.233 and
  0.236 decimal MB/minute), versus Phase 9's 27.69 and 28.61 kb/s. Transport
  includes upload and download. Under the synthetic sample, this projects
  about 2.33/2.36 MB per ten minutes and 14.0/14.2 MB per hour. Production
  capacity and user-perceived speech quality still need independent evidence.
- The optimized candidate build and the HTTP lockdown check passed with
  simulated opt-in flags set on a local Vercel Preview configuration.
  The packet-loss run timed out waiting for the browser's cancellation
  label after provider logs reported room removal. This remains a test
  limitation under that impaired profile. No audio implementation was
  changed for this release.
