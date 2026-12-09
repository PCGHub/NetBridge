# NetBridge validation

## Local and fixture results

| Command or check | Result |
| --- | --- |
| `npm ci --no-audit --no-fund` | Clean lockfile install on Node.js 24 |
| `npm run typecheck`, `npm run build` | Workspace TypeScript and optimized Next.js build passed |
| `npm test` | 16 tests passed |
| `npm run test:labs` | 70 fixture and offline tests passed |
| `python3 -B -m unittest discover -s labs/commercial` | Six commercial model tests passed |
| `npm audit --audit-level=moderate` | Zero known vulnerabilities reported |
| `actionlint`, `bash -n`, `git diff --check` | Workflow, shell syntax and whitespace checks passed |
| `bash supabase/tests/run-local.sh` | Disposable PostgreSQL 17. SQL migrations, 21-table RLS, client isolation, self-only history, budget, idempotency, worker privilege, delayed/unknown outcomes, shutdown and stale-snapshot races checked. Authenticated reservations also exercised consent denial, cross-account idempotency separation, replay conflicts, durable throttling and audit rows. |
| `bash tests/browser/run-local.sh` | Chromium 1365×900 and 390×844. Hydration, viewport overflow, probe, offline recovery, same-origin simulation reservation, malformed request rejection, fixture confirmation/login/reload/sign-out/recovery, forged admin metadata rejection and administrator TOTP enrollment and step-up. Mobile viewport emulation only. |

The local HTTP smoke covered the simulation homepage, catalogue, connectivity status and probe, probe validation, account and eligibility access, transaction denial and disabled request, diagnostics and webhook routes. A loopback probe load check returned all 750 expected nonce responses at up to 30 concurrent requests. The observed p95s were 4 ms for 50 requests at concurrency 1, 35 ms for 200 at 10, and 98 ms for 500 at 30. This is an application probe measurement on one machine. It does not establish database, telephony, or production capacity.

## Pending external verification

No real SMTP delivery, hosted Supabase acceptance, operator sandbox call, physical phone test, financial transaction or Vercel deployment occurred. Static workflow linting does not represent a separate full application lint suite. Use the draft pull request to verify the hosted run results for the exact commit.

## NetBridge Dev rollout rehearsal

The six migration files ran unchanged on disposable PostgreSQL 17. The read-only catalog query found 21 RLS-enabled tables, 32 indexes and zero direct client policies. The anonymous, authenticated and worker grants and both default-off simulation flags matched the expected settings. Existing SQL concurrency and reservation checks passed. Cloud CONNECT HTTP 403 and missing credential bindings prevented a hosted migration or Advisor run. See [the rollout](SUPABASE-DEV-ROLLOUT.md) for the hosted checks.

## Reported hosted baseline and local follow-ups

The project owner reports all six baseline migrations applied unchanged through the Supabase integration in NetBridge Dev on PostgreSQL 17.12. Hosted verification returned 21 RLS-enabled tables, 32 indexes, zero direct client policies, restricted worker and RPC permissions, a zero-kobo disabled wallet, a disabled reservation API and no enabled live providers. The original validation above records an earlier access state.

The two new migrations were rehearsed on disposable PostgreSQL 17. Local catalog inspection showed 45 indexes and no uncovered NetBridge foreign keys. A disposable event-trigger fixture still automatically enabled RLS after API execution grants were removed. The hosted timestamp copies were byte-compared with all six original SQL files. The locally verified account controls include phone sync from confirmed Auth data, number masking, consent grant and revocation, cross-account denial and the device-label cap. Desktop and mobile Chromium fixtures exercised the account forms. Hosted advisor refresh, SMTP, SMS, Auth and reservation acceptance remain pending.

## Eight-migration hosted history reconciliation

The PR rollout comment verifies both follow-ups applied unchanged in NetBridge Dev at versions `20261205163203` and `20261205163205`. The staging test byte-compares each mapped SQL source, checks that its original filename is absent from staging, and verifies the file count. Supabase CLI 2.75.0 matched all eight versions against a disposable PostgreSQL 17 history fixture over TLS. Its dry run reported the database up to date. With one temporary new migration added, the dry run listed only that file. The history remained unchanged and no NetBridge schema was created by either dry run. The linked hosted dry run is pending cloud access.

The protected preview smoke script passed against a loopback HTTPS fixture with a test certificate and test bypass binding. Hosted Vercel, SMTP and Supabase Auth were not exercised.

## Advanced communication tests

- PostgreSQL verified participant isolation, idempotent invitations, simulated incoming sponsorship, recipient heartbeat and acceptance, cancellation and expiration, release of queued reservations, duplicate-safe usage accounting and AAL2 emergency shutdown.
- Type checking and production build passed. The workspace suite passed 18 tests, plus 70 offline lab and six commercial model tests. npm audit reported zero known vulnerabilities.
- Desktop and mobile Chromium fixtures passed for calling and operations. A loopback-only LiveKit server exchanged actual audio between two Chrome sessions, rejected unaccepted admission, exposed positive transport bytes, and verified cancellation and usage persistence through the fixture.
- The managed cloud Chromium policy disallows direct peer ICE. The local fixture skipped only the direct loopback media assertion. The browser CI wrapper exercises the direct loopback and LiveKit room with synthetic microphones by default. There were no hosted carrier purchases or two-device measurements.

## VTpass Sandbox

Local validation passed with 23 workspace tests, 70 offline lab tests, six commercial tests, a production build and zero npm audit findings. Header selection, allowed destination, catalogue parsing, kobo precision, fixed test recipient, malformed responses, timeout and provider reconciliation were tested against fixtures. PostgreSQL exercised default-off gates, restricted RPC grants, duplicate claims, exact ledger values, cap enforcement, simulator exclusion, persisted requery cooldown and stale-result rejection.

Desktop and mobile Chromium fixture runs exercised authentication, the dashboard, mock call activation, the protected provider diagnostics view and default-off purchases. The local LiveKit regression covered real two-browser lab audio, positive transport bytes, cancellation and usage persistence. The managed cloud Chromium policy blocks direct peer ICE, so the direct loopback test remains separate in CI.

VTpass documentation, sandbox and Vercel Preview access returned cloud CONNECT HTTP 403. There are no direct hosted catalogue or VTpass transaction results in this report. No hosted database migration was applied during this phase.

## VTpass Phase 5B

All 24 workspace tests, TypeScript checks, production build, disposable PostgreSQL integration checks, desktop/mobile browser fixtures and local two-browser LiveKit regression passed. npm audit reported zero advisories. Database tests covered the designated administrator, AAL1 and missing consent denial, revocation, exact quote, a single claim after failed settlement, ordinary phone isolation and matching ledger release. Browser tests exercised consent UI with writes off. The loopback test remained separately gated by managed Chromium on this cloud machine.

A disposable Supabase CLI dry run used 11 history rows, including locally constructed communication timestamps, and listed only the Phase 5B migration. The actual communication rows still need read-only export before a linked plan. No hosted migration, purchase, SMS or enablement change was made in this phase.

## Phase 6 local automatic allocation

The disposable PostgreSQL suite passed with the local-only Phase 6 migration. It verified fail-closed connectivity evidence and balances, compatible unrestricted quotes, quote freshness, ordinary recipient consent, wallet and per-user caps, duplicate events, concurrent invitations, expiry, and release when a reserved quote expires or consent is revoked. The worker captured one allocation in the parallel test competing for one bundle's budget. Hosted migration staging still includes each hosted source once and excludes all local-only migrations. Type checking, production build, workspace tests, 70 offline lab tests, six commercial model tests and the dependency audit passed locally.

## Phase 7C audio recovery

The disposable LiveKit SFU exchanged audio between independent Chromium sessions with synthetic microphones. Both clients recovered twice using the same accepted call ID. The test checked a single LiveKit playback element per client after recovery, denied unauthenticated and unaccepted admissions, denied an expired admission, and verified cancellation while offline, cleanup and usage recording.

| Browser fixture | Caller recovery | Recipient recovery | Measured outgoing RTP payload | Inbound jitter | Observed loss |
| --- | ---: | ---: | ---: | ---: | ---: |
| Restore after browser offline | 2,069 ms | 2,061 ms | 13.9–14.9 kb/s | 1 ms | 0% |
| Restore with Chromium throttling | 3,664 ms | 3,655 ms | 16.7–17.0 kb/s | 1 ms | 0% |

The throttled run requested 150 ms latency and 12,000 B/s down and 8,000 B/s up. Chromium's packet-loss emulation did not register in sampled RTP counters. The recovery target was 10 kb/s and the measured RTP payload was higher. The recovery timer used the browser online event and movement in both audio RTP directions. ICE RTT was 1 ms in the sampled results. The unthrottled run met the 1–3 second target. The throttled run exceeded it. These local results do not establish hosted WAN recovery, audible intelligibility or codec performance on physical devices.

The optimized build, TypeScript, 25 workspace tests, 70 lab tests, six commercial tests and disposable PostgreSQL concurrency suite passed. npm audit reported zero known vulnerabilities. The managed browser skipped the existing direct peer ICE smoke assertion, and the separate two-client LiveKit test ran.

## Phase 8B activation and recovery integration

The disposable browser suite used the Phase 6 SQL policy and ledger for the same invitation later admitted to the Phase 7 LiveKit room. A duplicate request key created only one invitation. One simulated 10,000-kobo reserve and one matching capture occurred while the recipient was offline. The captured allocation did not create presence, permit acceptance, or grant an audio token. Playwright restored the recipient connection separately. The recipient then established authenticated presence and accepted, and both browser clients exchanged audio.

| Measured fixture milestone | Elapsed |
| --- | ---: |
| Start invite interaction to reserved state in the caller UI | 1,697 ms |
| Disposable worker tick to simulated settlement completion | 121 ms |
| Start injected connectivity restoration to authenticated presence in the recipient UI | 1,160 ms |
| Start accept interaction through both clients showing positive transport bytes | 5,948 ms |
| Bidirectional audio recovery, unthrottled | 1,808–1,855 ms |
| Bidirectional audio recovery, browser throttling | 3,287–3,586 ms |

Recovery samples showed 12.6–17.9 kb/s outgoing audio payload, 2–9 ms jitter, and zero observed loss. The local fixture does not establish carrier delivery, actual zero-data recovery, WAN performance, or intelligibility.

The disposable PostgreSQL suite exercised stale evidence, unknown balance, revocation, expired quotes, duplicate invitations, cancellation and delayed or failed settlement. Type checking, production build, 25 workspace tests, 70 lab tests and six commercial model tests passed. npm audit reported zero known vulnerabilities.

## Server-side call termination

The pinned disposable LiveKit server was configured with room auto-creation disabled. Two authenticated browser clients were carrying audio before cancellation. The test blocked their app RPCs and exercised overlapping cancellation attempts. Both were disconnected by LiveKit in 442 ms, and the database recorded one cancellation audit event. A confirmed third account could not cancel the call, and cleanup left the unrelated room intact.

The supervised cleanup worker disconnected a connected client 2,243 ms after expiry was injected and 2,007 ms after an AAL2 administrative shutdown was requested. Previously issued room-scoped tokens were rejected after deletion. A fresh token request was denied for expired and shut-down calls after communications were resumed. A failure-injection test verified that provider failure leaves removal pending, a later sweep retries, and a database error prevents deletion. SQL tests verified that the cleanup role cannot access call rows directly or execute the simulation worker.

Local TypeScript, optimized build, 26 workspace tests, 70 lab tests, six commercial tests, PostgreSQL concurrency tests and the LiveKit browser wrapper passed. npm audit reported zero known vulnerabilities. Hosted SFU replay behavior, supervised worker deployment and deletion latency remain to be verified.

## Final LiveKit security integration

The disposable SFU rejected both a never-created room and a deleted room with HTTP 404, `requested room does not exist`. The test decoded the replay fixture’s expiration in memory and confirmed it was still valid at the attempt. The browser run also covered authenticated desktop and mobile-emulated participants, refresh and rejoin, duplicate identity replacement, two-client cancellation, expiry, AAL2 shutdown, offline termination, unauthorized provisioning, and a provider create arriving after terminal state. The worker deleted the late room and the database continued to deny new creation claims. An unrelated room remained intact. Unit coverage injected partial revocation, deletion and database failures, and the isolated database suite verified overlapping worker lease exclusion and least privilege.

| Local observation | Result |
| --- | ---: |
| Normal bidirectional RTP recovery | 2.145–2.359 s |
| Throttled recovery after initial token expiry | 3.934–3.979 s |
| Two-client cancellation | 368 ms |
| Expiry cleanup | 2.016 s |
| AAL2 shutdown cleanup | 596 ms |

Recovery samples showed 12.5–17.7 kb/s RTP payload, 1–2 ms jitter and 0% observed loss. Browser throttling and mobile emulation do not establish physical-device performance. The managed local browser skipped the direct peer ICE assertion and exercised the two-client LiveKit path. The optimized build, TypeScript, 26 workspace tests, 70 lab tests, six commercial tests and the disposable PostgreSQL suite passed. npm audit reported zero known vulnerabilities.

Hosted Cloud revocation, replay reason and worker installation remain pending. Neither managed admission nor cleanup was enabled on hosted infrastructure.

## Render cleanup worker container

The dedicated image built with locked worker workspace dependencies and passed the non-root Node.js 24 and PostgreSQL client checks. The default startup guard refused to run with the activation flags off. Image metadata held no runtime credentials. The worker ran with a read-only filesystem and no capabilities in an isolated namespace with disposable PostgreSQL 17 and LiveKit.

A competing process could not acquire the held PostgreSQL lease. A temporary SFU outage produced a degraded health event. After recovery the worker deleted the terminal room and logged healthy status. SIGTERM during an in-flight provider operation exited with status zero and released the lease within the 30-second shutdown allowance. The workspace and disposable SQL regression suites passed. The Render template was checked locally for one Starter worker, manual deploys, and disabled activation. No Render service was created.

## Managed call rooms database security review

On disposable PostgreSQL 17, the read-only review check verified the dedicated cleanup login, the two allowed RPCs, restricted definer owners and RLS. The database reported 29 RLS-enabled NetBridge tables and zero direct client policies. Live permission-denial probes covered Auth users, participant data, wallet, ledger, orders, VTpass attempts, audit records and administrative RPCs. A second login could neither use nor release another login's lease with the same UUID. Lookup was denied without an active lease, expired leases could be taken over, and oversized batches returned no rows. Verified caller and recipient claims worked. Unverified and unrelated accounts were denied, and resuming communications did not revive cancelled calls.

The Docker worker recovered from SFU failure and released its lease on SIGTERM. The two-client LiveKit suite passed cancellation, expiry, shutdown, and rejection of a still-valid replay token. The local Chromium environment skipped the direct peer ICE assertion. Type checking, the build, 26 workspace tests, 70 lab tests, six commercial tests and npm audit passed with zero reported vulnerabilities. The candidate SQL and review check passed their checksum verification and remain outside hosted staging.

## Phase 8D simulated settlement

The local Phase 6 worker exercised configurable success, delay, failure and unknown outcomes. PostgreSQL verified one reserve and capture under concurrent invitation and reconciliation attempts, the original order UUID on every poll, maximum four automatic polls, and correct late settlement after expiry or cancellation. Revoked consent and stale evidence block dispatch. In-flight outcomes retain the hold until definitive settlement, and post-settlement presence and explicit acceptance are still required.

The Docker cleanup regression, two-client LiveKit tests, type checking, optimized build, 26 workspace tests, 70 lab tests and six commercial tests passed. npm audit reported zero known vulnerabilities. The local Chromium run skipped the direct peer ICE assertion and ran the independent LiveKit SFU suite. See [Phase 8D measurements](PHASE8D-BOOTSTRAP.md#verification-notes).

## Phase 9 audio and physical worksheet

Disposable desktop and mobile Chromium passed authenticated worksheet access, anonymous redirect, layout, manual observation and JSON export, reload reset and blocked carrier cases. The two-client LiveKit fixture measured three join, normal recovery and impaired recovery trials. An ICE-TCP relay dropped 153 of 1,535 media frames during the impaired trials. The UDP unit fixture dropped exactly 10 of 100 Opus RTP datagrams. See [Phase 9 measurements](PHASE9-PHYSICAL.md#measurements).

PostgreSQL security and concurrency, Docker worker cleanup, TypeScript, optimized build, 28 workspace tests, 70 lab tests and six commercial tests passed. npm audit reported zero known vulnerabilities. The managed local browser skipped direct peer ICE and carried LiveKit media via the controlled ICE-TCP relay.

## Phase 10F commercial and load validation

The shared model passed the six default populations, validity-sensitive rounding, edited infrastructure, zero-payer and full-payment-fee boundaries. Desktop and mobile Chromium passed anonymous and non-admin rejection, AAL1 denial, AAL2 access, population selection and numeric edits. TypeScript, optimized build, 30 workspace tests, 70 lab tests, seven commercial tests, disposable PostgreSQL concurrency and security, Docker cleanup and the two-client LiveKit suite passed. npm audit reported zero known vulnerabilities.

The disposable benchmark completed 2,624 API calls, 384 invitation attempts and 240 worker ticks with zero unexpected errors. The budget limited 192 unique invitations to 128 reserves. There were 80 captures, 32 releases and 16 bounded unresolved holds. A separate SFU benchmark passed concurrent audio with two rooms and four endpoints. See [latency, throughput and resource measurements](PHASE10-COMMERCIAL.md#measured-fixture-load).

## Password recovery repair

Disposable Auth browser tests used separate password-backed accounts with and without verified TOTP. They exercised invalid and expired links, recovery session binding, mismatched and reused passwords, insufficient assurance, rejected updates without a success message, credential rotation, recovery cookie cleanup, global session revocation and administrator step-up after recovery. Browser fixtures also exercised email registration and Google PKCE initiation. TypeScript, optimized build, 30 workspace tests, 70 lab tests and seven commercial tests passed. npm audit reported zero known vulnerabilities.

Hosted email delivery and password changes were not performed in this test run. An independent local LiveKit regression confirmed audio join and recovery before timing out while waiting for the cancellation UI. The room cleanup was logged as successful. The browser suite used the existing managed-Chromium direct ICE skip. See [the hosted recovery checklist](AUTH-ACCEPTANCE.md#password-recovery-repair).
