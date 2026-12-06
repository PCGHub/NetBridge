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


## Server-side termination

NetBridge only issues audio tokens when `NETBRIDGE_LIVEKIT_MANAGED_ROOMS=true`. Before setting it, verify on an independent LiveKit deployment that `room.auto_create: false` blocks a still-valid room-scoped join token after room deletion. Keep this setting off for providers on which that behavior cannot be demonstrated. The server explicitly creates rooms for accepted calls, rechecks admission before signing, and uses the existing participant identity and microphone-only grants.

A confirmed participant cancellation requests deletion of that exact room. A supervised, separate worker reconciles cancelled, expired and administratively terminated rooms with the database every two seconds after each pass. Duplicate deletion treats a missing room as already gone. Provider or database failure leaves cleanup unconfirmed and the next sweep retries it. The worker reads terminal IDs through a dedicated role without wallet or call mutation grants.

The candidate at `supabase/local-migrations/20261206210000_managed_call_rooms.sql` is excluded from hosted staging. It preserves terminal state when an administrator resumes communications after shutdown. Hosted acceptance requires reviewing the candidate, provisioning a dedicated login as a member of `netbridge_call_cleanup`, and supervising `node scripts/run-call-cleanup.mjs` with `NETBRIDGE_CALL_CLEANUP_ENABLED=true`, the server-only LiveKit configuration and the approved PostgreSQL connection. Verify the room-recreation control and cancellation, expiry, shutdown and replay against the intended SFU before enabling audio admission.

While a terminal room still exists during a provider outage or before the reconciliation pass, LiveKit may accept a previously issued bearer token. Fresh tokens are denied by the database call state. A deployed provider must support disabling room auto-creation to reject replay after deletion, including after an outage. Hosted latency and provider compatibility remain unverified.
