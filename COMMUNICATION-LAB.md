# NetBridge communication lab

## Call activation and simulated sponsorship

Signed-in test participants open `/calls`. The recipient shares their call address. The **Mock VoiceBridge call client** submits an idempotent invitation through the same NetBridge logic used by the dashboard. It does not call or import VoiceBridge.

The database records invitation creation, acceptance, cancellation and expiry. A heartbeat is an authenticated active browser request, valid for 40 seconds. An offline endpoint cannot generate one. This proves contact with NetBridge, without establishing carrier reachability or actual zero-data delivery.

An incoming invitation may reserve synthetic data only when the dedicated simulation wallet and reservation API are enabled and the recipient is verified, eligible and has opted in. The existing engine applies all budget and cooldown checks. A reachable or accepting recipient does not need an outstanding synthetic reservation. Cancellation and expiration release queued reservations; uncertain and delivered allocations remain for reconciliation. The worker sweeps expiration and selects work under the same wallet lock. The hosted switches should remain off.

## Audio

- **Local loopback** sends microphone audio between browser peer connections. It requests Opus mono, DTX and in-band FEC through SDP, and adjusts the sending bitrate target among 7, 10, 16 and 28 kb/s. It retries ICE with bounded backoff. Browser and codec negotiation determine which parameters apply.
- **Independent LiveKit lab** issues microphone-only room join tokens for verified participants in an accepted invitation. Tokens last up to 60 seconds and expire by the invitation deadline. Browser offline events tear down the transport while preserving the logical call and authenticated identity. When the browser comes online, the client requests fresh admission to the same room. Shorter signaling interruptions use LiveKit SDK recovery. Both paths have finite retry schedules and keep audio gated until admission succeeds. Five-second checks and the invitation deadline stop supported clients on cancellation, expiry or revoked admission. Managed LiveKit rooms also support server-enforced removal. See the rollout requirements below.
- Recovery starts at the browser online event or the first successful signaling/admission response when the browser stays online. It ends when outgoing and incoming audio RTP both advance between samples. During recovery the client targets at most 10 kb/s, with an adaptive 7 kb/s option under severe conditions. It retains mono, Opus DTX and redundant audio. The metric reflects RTP transport and can be affected by silence suppression. Physical-device testing is required to evaluate audible recovery and intelligibility.
- Loss, jitter, ICE round-trip time, measured audio payload rate, outgoing capacity estimates and transport byte counters are distinguished. Browsers may omit some counters. Completed room sessions record observed WebRTC transport bytes and duration with idempotent IDs. These measurements are browser-reported endpoint totals, without carrier billing or cross-device WAN verification.

Run the wrapper after the build on a machine with Docker and Chromium:

```sh
npm run build
bash tests/browser/run-livekit.sh
```

It starts a pinned LiveKit container bound to loopback ports 7880–7882 and uses synthetic development credentials and the local Auth fixture. Set `NETBRIDGE_CHROMIUM` where needed. If an organization-managed browser prevents direct peer-to-peer ICE, `NETBRIDGE_TEST_MEDIA=false` skips only the direct media assertion. The separate two-browser LiveKit test still runs. A separate room uses the optional independent LiveKit configuration in `.env.example`. Keep its API secret server-side.

## Operations and usage

An administrator with AAL2 can see ringing invitations, unknown allocations and 30-day counts of lab sessions, aggregate duration, observed transport bytes and simulated captured kobo. These figures are operational accounting, without a pricing or invoicing model. Emergency shutdown pauses call activation and disables both simulation wallet switches in a database transaction. The client checks admission and disconnects on the next refresh. Re-enabling requires an approved operator action in the dedicated development environment.

New migrations are local/CI verified candidate changes. The eight previously applied hosted files remain unchanged. Hosted infrastructure, auth and rollout are handled separately.

## Phase 8B end-to-end fixture

The LiveKit wrapper starts the same socket-only disposable PostgreSQL fixture as the SQL suite. Browser call state and mutations run the existing authenticated RPCs against that database. The loopback Auth fixture supplies identities, and the test operator injects synthetic zero-balance evidence, an eligible quote, and a worker tick. No vendor is contacted.

The test asserts that a captured simulated allocation leaves the invitation ringing, the offline recipient without presence, and audio admission denied. Playwright explicitly restores connectivity. The recipient browser then sends an authenticated heartbeat and accepts the same invitation. Both clients join the same LiveKit room and recover audio after subsequent interruptions. This fixture makes no claim that settlement can restore connectivity or reach a handset before it comes online.

Stale or unknown evidence, expired quotes, consent revocation, and delayed, failed or cancelled allocations are exercised in disposable PostgreSQL. Carrier evidence and zero-data bootstrap remain external dependencies. Server-side removal is verified separately in the managed-room fixture below.


## Managed LiveKit Cloud activation checklist

The owner reports a physical LiveKit Cloud join, forced disconnect and no-auto-create check. The exact hosted replay rejection and Cloud token revocation remain acceptance steps. NetBridge keeps managed admission and cleanup disabled pending approval.

- Review the two local migration candidates, `20261206210000_managed_call_rooms.sql` and `20261207210000_call_room_provisioning.sql`, against the approved NetBridge Dev migration history. Both are excluded from hosted staging. Confirm that the independent LiveKit project has auto-creation disabled.
- In protected Preview, bind `NETBRIDGE_LIVEKIT_URL` (the dedicated `wss://` endpoint), `NETBRIDGE_LIVEKIT_API_KEY` and `NETBRIDGE_LIVEKIT_API_SECRET` as server-only variables. Keep `NETBRIDGE_LIVEKIT_MANAGED_ROOMS=false` pending approval.
- Prepare one supervised worker using Node.js 24, PostgreSQL client tools, the locked npm dependencies, and the approved repository checkout. Run `node scripts/run-call-cleanup.mjs`. Bind the same LiveKit settings and the dedicated PostgreSQL `PGHOST`, `PGPORT`, `PGDATABASE` and `PGUSER`. Use a protected `PGPASSFILE` or managed secret binding, and `PGSSLMODE=verify-full` with the trusted CA. The login needs membership in `netbridge_call_cleanup` only. Keep both worker flags disabled until approved.
- Use one replica with restart-on-failure and at least 30 seconds of shutdown grace. The PostgreSQL lease protects against overlapping sweeps and expires after 90 seconds if the process dies. Each provider request is bounded to three seconds, SQL subprocesses to four seconds, and failing sweeps back off to 30 seconds. Monitor redacted `call_cleanup_health` and `call_media_cleanup` events. Alert on sustained degradation or no successful health event for 90 seconds. Retain the cancellation/admin audit and provisioning-claim events without storing bearer tokens.
- After approval and schema verification, start the worker with both managed flags enabled. Observe healthy sweeps before enabling managed admission in protected Preview. Test a two-participant call, authorized recovery, wrong-account denial, terminal disconnect and still-valid replay. Separately verify Cloud revocation with two connected participants or a sacrificial pre-issued token on an approved independent test room, and record exact outcomes without saving tokens. Keep purchases, SMS and Phase 5B settings disabled.
- To stop admissions, turn off `NETBRIDGE_LIVEKIT_MANAGED_ROOMS` in Preview. Keep the worker running long enough to reconcile terminated rooms if it remains authorized to do so.

A starting worker allocation is one shared vCPU and 128–256 MiB RAM. Budget roughly $0 incremental if it fits an approved existing runner, or allow an indicative $5–10/month for a small always-on runner. This excludes LiveKit Cloud plan and usage, database charges, and region-specific pricing. There is no new runtime charge for preparing the worker.

For the dedicated Docker image and disabled Starter worker template, see the [Render deployment runbook](docs/RENDER-CALL-CLEANUP.md).

### Token lifecycle and termination behavior

A call UUID determines one unique room. The database gives one creation claim to an authenticated participant of an active accepted call, with the same lock order as terminal mutations. The app checks state again after provisioning and before signing. Other requests can use that existing room but cannot recreate it. The long empty and departure timeouts support reconnecting after the initial token expires. If the one-time provisioning attempt fails before the room exists or the provider purges an active room, start a new invitation with a new room ID. If a provider operation was already in flight at termination, the worker can remove its late room. The application will not authorize a token for that terminal state.

Initial tokens are room-scoped, microphone-only, and valid for at most 60 seconds or until the earlier invitation deadline. LiveKit can issue refreshed JWTs over signaling. The SDK stores the replacement and may use it to resume transport, so 60 seconds is an initial token limit rather than a connection lifetime or a bound on all provider tokens. A full browser reconnect in this app requests fresh authenticated admission. Termination calls `RemoveParticipant` with a revocation timestamp for connected identities, then deletes the room. It records failures independently. A successful deletion prevents replay after removal when auto-creation is disabled, even when individual revocation could not be confirmed. Outages and an in-flight sweep can leave an old token usable until the terminal room is removed. LiveKit Cloud's revocation behavior and retention window require hosted verification.
