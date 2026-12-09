# NetBridge pilot readiness

Base revision `5deaf804379cf19a62df744d05a454c2de771df5`. The target is a
protected Preview pilot over existing connectivity. Carrier provisioning and
production remain subject to separate approvals and evidence.

## Audio and terminal calls

After valid admission, the browser overlaps microphone acquisition with SFU
signaling. It silences the track until publication and releases discarded
tracks. The application retains the existing retry schedule, room claim,
terminal checks, expiry and 250 ms RTP observation interval. The recovery
metric still ends at advancing RTP counters in both directions.

The cancellation test isolates the SFU by blocking the application's
periodic admission request. A failed check previously dropped the room and
removed SFU listeners, sometimes before the SFU could deliver its terminal
reason. The client now silences both directions as soon as the check fails
and retains the attached room briefly to receive the terminal notification.
It retries the check at bounded intervals and falls back to ordinary recovery
after five seconds. Grants are never issued by the client.

Browser-supplied durations and byte counts are diagnostic observations. The
administrative UI identifies the source, and the telemetry RPC stores them
only in the audio-lab table. No forecast should use these observations as
billing evidence. Future billing requires authenticated server/provider
evidence reconciled against the independent ledger.

## Database compatibility and review order

The owner reported 11 hosted migrations with 25 RLS-protected private tables,
nine public functions with anonymous execution denied, no ordinary client
table grants, disabled wallet/reservation/VTpass switches, no enabled
policies, and paused activation. These are operator observations. The
disposable rehearsal models the 11 applied source migrations and checks the
25-to-29-table difference.

| Review order | Source candidate | Adds or changes | Depends on |
| --- | --- | --- | --- |
| 1 | `20261205231500_vtpass_isolated_recipient.sql` | `vtpass_acceptance_window`, consent and capped transaction gates | Hosted VTpass acceptance, including actual hosted version `20261205231004` |
| 2 | `20261206190000_phase6_simulated_call_allocation.sql` | `simulated_data_observations`, `simulated_data_quotes`, automatic simulated allocation | Hosted call state, simulation wallet, ledger, recipient controls and worker routines |
| 3 | `20261206210000_managed_call_rooms.sql` | Constrained pause owner, trigger and cleanup group | Existing call activation records and wallet pause flag |
| 4 | `20261207210000_call_room_provisioning.sql` | `call_cleanup_lease`, claim RPC and terminal-room lookup | Managed cleanup group and authoritative call state |

Steps 2–4 remain local-only review candidates. Their presence in the fixture
does not include them in hosted CLI staging. The reviewer must reconcile the
11 existing versions against the exact project and SQL in the committed map,
inspect the pending list without replay or repair, and authorize each
candidate. Maintain a paused, disabled system throughout. Check trusted
owners, fixed search paths, RLS, anonymous and ordinary client grants, and
dedicated cleanup login isolation after each authorized rollout. Do not
create a cleanup login or connect a hosted worker during this pilot release.

The rehearsal uses an isolated PostgreSQL container, backs up the 25-table
baseline, applies all candidates in order, runs managed-call security checks,
and restores the baseline to an empty database. For a future hosted rollback,
pause traffic first and use an authorized recovery project or supported
point-in-time restoration. Validate grants and ledger invariants before
cutover. A code rollback cannot reverse ledger activity or provider effects.

## Carrier and cost acceptance

The operator confirmed that official VTpass documentation supports data
purchases and transaction verification for MTN, Glo and Airtel. Documentation
prices are examples. Before onboarding, obtain approved KYC, secure sandbox
and production credential procedures, fixed product identifiers, expiry and
size definitions, wholesale quotes, fees and taxes, minimum funding, quality
and rate limits, refunds, original-reference reconciliation, and support
contact terms. Obtain written operator permission for any bootstrap method.

For a separately approved physical trial, use two eligible and consented
test SIMs on named networks. Capture before/after balances with Wi-Fi off
where appropriate. Record whether a usable bootstrap path already existed,
then separately measure incoming and outgoing calls. Record bundle delivery,
usable internet and bidirectional audible speech as distinct events. Verify
duplicate and uncertainty handling without repeating a purchase. Use
timestamped receipts to reconcile quoted and actual wallet debits, fees,
expiry, refunds and effective cost per successful completed call. Store only
redacted evidence. A test purchase and any SMS require separate authorization.

## Release evidence

The draft PR remains unmerged. Match the full SHA of the revision containing
this report against the Vercel commit check and GitHub CI. Keep all hosted
activation and provider switches disabled.
[Protected Preview](https://pcgh-netbridge-git-feat-netbr-956d91-pcgrowthhub-2263s-projects.vercel.app/) · [Draft PR checks](https://github.com/PCGHub/NetBridge/pull/1/checks)

## Verification and measured performance

TypeScript, production build, dependency audit (zero known vulnerabilities),
31 workspace, 70 lab and seven commercial tests passed. The browser suite
passed recovery, MFA, desktop and mobile regression, concurrent cancellation,
terminal cleanup, expiry and replay denial. Direct peer loopback ICE was
unavailable in this managed browser, so the separate two-client SFU fixture
provided the media evidence. PostgreSQL, the 25-to-29-table upgrade and
pre-upgrade restore, the Preview lockdown check, and Docker worker regression
all passed. The first CI revision lacked the dedicated cleanup login in the
upgrade fixture. The next revision supplied it and passed the rehearsal.

| Profile (three trials, two endpoints) | Endpoint recovery samples (ms) | Median (ms) | p95 / max (ms) | Failed recoveries |
| --- | --- | ---: | ---: | ---: |
| Normal | 2657 / 2506, 2976 / 2826, 2827 / 2924 | 2826.5 | 2976 / 2976 | 0 of 6 |
| Weak | 4665 / 4757, 4306 / 4153, 3916 / 3760 | 4229.5 | 4757 / 4757 | 0 of 6 |

Each weak trial used 150 ms HTTP latency, 80 ms relay delay with ±25 ms
jitter, and actual loss of 43/427, 48/478 and 41/409 media frames. p95 uses
nearest rank over six endpoint measurements. Weak recovery exceeded three
seconds in all six samples and was slower than the prior 3.724/3.764 s
two-endpoint measurement. The few shared-runner samples do not isolate the
effect of microphone overlap. Initial join instrumentation recorded
662–1158 ms admission, 1401–1836 ms signaling, and 77–427 ms microphone
acquisition, now overlapping signaling. After impairment, the cancellation
test saw the terminal label and removal of audio on both clients with their
admission actions blocked. Cancellation took 449 ms.

The 10.083-second steady transport sample measured 15,413 uploaded and
17,115 downloaded bytes at the caller and 15,563 uploaded and 18,403
downloaded bytes at the recipient. Corresponding RTP payload totals were
16,452 and 17,483 bytes. The total transport rates were **25.81 / 26.95 kb/s**,
about **0.194 / 0.202 MB per minute**, **1.94 / 2.02 MB per ten minutes** or
**11.61 / 12.13 MB per hour** if sustained. These are synthetic media
transport projections excluding HTTP and signaling.

The controlled commercial load suite reported zero unexpected errors.
The 64-client mock Auth API reached 162.31 requests/s at p95 754 ms.
The invitation burst reached 95.57 operations/s at p95 267 ms with
budget and duplicate assertions intact. Four SFU endpoints in two rooms
reached bidirectional RTP in 1814–1930 ms. These samples establish fixture
behavior and indicate that weak recovery remains a pilot constraint.

The tested application revision is
`53ff1022105ce35cf6425ca605761d2853d4175e`.
[Vercel application deployment](https://vercel.com/pcgrowthhub-2263s-projects/pcgh-netbridge/6gKLejHfgGEudVkFpka3K3CWKZTG)
