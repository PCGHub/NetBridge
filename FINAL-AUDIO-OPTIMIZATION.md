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

## Baseline bottleneck

Instrumentation-only revision `a2057ff` completed 20 cycles per profile,
40 endpoint samples each, with zero failed recoveries. The first harness run
stopped on a smoke-test ECONNRESET, so the extended run was repeated
independently of smoke setup. Recovery metrics were collected before the
transport change.

| Profile | Recovery median / p95 / max (ms) | Detection upper bound median (ms) | Admission complete (ms from restore) | Signal setup (ms) | Signal to room-ready (ms) | Capture / publish (ms) | Remote subscription / playback advancement (ms from restore) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Normal | 2352.5 / 2985 / 3270 | 3 | 568 | 94 | 1213 | 55 / 48 | 1980 / 2096 |
| Weak | 3938.5 / 4367 / 4852 | 2 | 752 | 630 | 1264 | 52 / 410 | 3333 / 3488 |
| Latency | 2616.5 / 2793 / 2854 | 2 | 433 | 376 | 1210 | 42 / 45 | 2105 / 2242 |
| Loss | 2184 / 2411 / 2435 | 2 | 402 | 78 | 1210 | 45 / 46 | 1766 / 1938 |

Stage columns contain medians. Microphone capture overlaps signaling.
Publication duration starts at room-ready and includes any wait for capture.
Playback advancement is the median among traces where it was observed
by the RTP endpoint. The main measured cost was transport setup after
signaling. Under the combined weak profile, signaling, publication and
subscription contributed additional delay. Faster microphone acquisition
alone could not eliminate that work.

## Optimization decision

A first candidate tried to retain the already authorized, muted room over a
short browser interruption, then revalidate it before restoring audio.
None of the first 20 normal cycles selected the retained path. The SDK
reports the browser offline transition as reconnecting, which means the
experiment could not rely on an unchanged transport. That candidate was
discarded rather than extending the lifetime of an uncertain session.

The production candidate negotiates the silent microphone publication in
parallel with transport setup using the SDK public API and a fresh server
grant. It still waits for both operations, checks the current room
generation, then unmutes. It preserves the original retries and tear-down,
AAL and room authorization, expiry, terminal events, and replay rules.
Mono Opus, DTX, adaptive bitrate and packet-loss controls remain in place.

## Before and after

Each row represents 20 cycles and 40 endpoint observations per revision.
There were zero failed recoveries in either extended run.

| Profile | Baseline median / p95 / max (ms) | Candidate median / p95 / max (ms) | Median change |
| --- | ---: | ---: | ---: |
| Normal | 2352.5 / 2985 / 3270 | 2311 / 2759 / 2915 | −41.5 ms |
| Weak | 3938.5 / 4367 / 4852 | 3570 / 4002 / 4214 | −368.5 ms |
| Latency | 2616.5 / 2793 / 2854 | 2671 / 2916 / 2944 | +54.5 ms |
| Loss | 2184 / 2411 / 2435 | 2224.5 / 2561 / 2814 | +40.5 ms |

In the combined weak profile, publication completed a median 961 ms
before room-ready, compared with 410 ms after room-ready on the baseline.
Remote subscription moved from 3333 to 3032 ms after restoration, and
observed playback advancement from 3488 to 3084 ms. Signal setup stayed
at 630 ms. The remaining signal-to-room-ready interval was 1284 ms,
similar to baseline. Fresh admission still completed at 722 ms median.
The isolated latency and loss cases did not improve in this run.

Cancellation reached the engaged clients in 538 ms (baseline 535 ms),
and the still-valid token could not reopen the deleted room. Steady
combined upload/download transport measured 29.71 and 30.49 kb/s per
endpoint, about 13.37 and 13.72 decimal MB/hour if sustained (baseline
14.04 and 13.83). These are transport samples excluding HTTP/signaling
and ordinary device traffic.

The cancellation and zero-failure targets passed in the fixture. The
normal and weak median targets, weak p95 below 4000 ms, and below-13 MB/hour
transport target remain open. Physical network switching and audible quality
remain unverified. Further work should measure a transport-resume strategy
on devices or an isolated real network-path change before altering the
reconnect authorization boundary.

## Regression and Preview evidence

The application revision `44fddcfd15f759b123c69314e106bb909c5e67a9`
passed both GitHub CI checks, TypeScript, production build, dependency
audit (zero known vulnerabilities), 31 workspace, 70 lab and seven
commercial tests, disposable PostgreSQL and migration restoration, Docker
cleanup, Preview write-lockdown, MFA/recovery and desktop/mobile browser
regression. The extended LiveKit suite verified valid room admission,
two-way RTP, provider termination and token replay denial. Direct peer
loopback ICE was unavailable in the managed browser. The independent
two-client SFU fixture supplied the media evidence.

The report-only follow-up has its own Preview commit and checks.
[Application deployment](https://vercel.com/pcgrowthhub-2263s-projects/pcgh-netbridge/13qCqKXfeJTRrjCj6pEw14jH8G5v) ·
[Protected Preview](https://pcgh-netbridge-git-feat-netbr-956d91-pcgrowthhub-2263s-projects.vercel.app/) ·
[Draft PR checks](https://github.com/PCGHub/NetBridge/pull/1/checks)
