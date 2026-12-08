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
