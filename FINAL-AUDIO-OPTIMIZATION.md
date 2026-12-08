# NetBridge final audio optimization

Baseline `30b674172d34595e441ff094b7ab11aae9cb2c96`. Tests use the same
disposable PostgreSQL, mock Auth and local LiveKit SFU. The protected Preview
is for review. There is no hosted activation, database change or spending.

## Measurement

Run the optimized Next.js build with hosted public URL and key variables
removed from the build environment, then:

```sh
NETBRIDGE_PERF_ONLY=true NETBRIDGE_TEST_UDP_RELAY=true NETBRIDGE_PERF_TRIALS=20 \
  bash tests/browser/run-livekit.sh
```

The extended suite interrupts both browsers twenty times per profile.
Normal restores the unthrottled network. Weak combines 150 ms browser
latency, bandwidth limits, 80 ms ±25 ms media delay, and periodic actual
media-frame loss. Latency and loss profiles isolate those groups of effects.
The browser reports a synthetic Wi-Fi or cellular connection type. This is
not a physical carrier handover. The predicate stays unchanged: the first
scheduled observation of advancing RTP in both directions under valid
admission. The sample cadence remains 250 ms. Playback advancement is a
browser-clock observation, independent of physical audibility.

The trace separates browser detection, admission and its server substeps,
signal connected, room transport ready, microphone capture and publication,
remote subscription, and observed playback advancement. Trace entries after
the measured RTP endpoint can be missing. Detection is bounded above by the
browser marker taken just before the harness issues its restore command. The
SDK's room-connected boundary includes transport setup and is not an
isolated low-level ICE timestamp. Percentiles use nearest rank.
