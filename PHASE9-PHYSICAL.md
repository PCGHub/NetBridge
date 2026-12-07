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

## Disposable technical verification

After an optimized build, run the existing fixture with three trials per profile:

```sh
npm run build
NETBRIDGE_TEST_UDP_RELAY=true NETBRIDGE_PERF_TRIALS=3 bash tests/browser/run-livekit.sh
```

The server records verified authentication, transactional claim, SFU room provisioning or lookup, final call-state revalidation, and JWT signing durations. The browser records action time including SDK load, signaling and ICE establishment, microphone publication, and the first interval with advancing audio RTP in both directions. Navigation is measured separately, including the refreshed caller view. Run-to-run variation includes action scheduling, CPU load and browser stats sampling. The first trial provisions a room and later trials rejoin the already accepted, authorized room.

Initial joins use mono Opus, DTX and a 12 kb/s target ceiling. Reconnects can use redundant audio and start at 10 kb/s. The existing adaptive thresholds can lower the target to 7 kb/s. The ceiling is an encoder request. While connected and stable, browser stats are sampled about once per second. The five-second server admission checks continue.

The local relay can impair actual RTP/SRTP frames on loopback UDP and on length-framed ICE-TCP. It leaves STUN and DTLS untouched, delays forwarded media frames by 80 ms with a repeating ±25 ms variation, and drops every tenth media frame in the weak profile. The independent relay test sends real RTP datagrams containing an Opus silence payload and verifies the missing sequence numbers. Browser throttling separately adds 150 ms request latency, restricts throughput and changes the reported connection profile to cellular. These are repeatable disposable conditions. They do not establish physical handover, end-user intelligibility, or carrier data usage.

For physical follow-up, use two independent confirmed test accounts on approved devices and the same protected Preview build. For each approved connection profile, repeat at least three times with listening at both ends, record join-to-media and interruption-to-audible-audio separately, and record actual connection type and device/browser. Export the worksheet as manual evidence and associate it with the commit without including credentials, phone numbers or tokens. If authorized audio is unavailable, record the test as blocked. Carrier cases require the separate gates above.

### Measurements

| Local metric | Phase 8D | Phase 9 |
| --- | ---: | ---: |
| Acceptance to bidirectional audio, including navigation | 10.000 s | 4.168 s |
| Join to bidirectional RTP, caller / recipient | Not isolated | 2.501 / 2.501 s, 2.251 / 2.251 s, 2.258 / 2.258 s |
| Normal recovery, caller / recipient | 2.258–2.377 s | 2.416 / 2.321 s, 2.184 / 2.344 s, 2.239 / 2.148 s |
| Weak recovery, caller / recipient | 3.492–3.861 s with browser throttling | 3.735 / 3.641 s, 4.226 / 3.881 s, 3.751 / 3.906 s with actual frame loss and jitter |
| Total transport, caller / recipient | 38.9 / 35.2 kb/s over 2.153 s | 27.69 / 28.61 kb/s over 10.018 s |

Median join-to-RTP was 2.258 s, normal recovery 2.280 s, and weak recovery 3.816 s. Navigation took 1.182 s on the caller and 0.903 s on the recipient. Join stage medians were 4.5 ms Auth, 195.5 ms claim, 4.5 ms room setup or lookup, 222.5 ms final revalidation, 0.5 ms signing, 484 ms admission plus client preparation, 1.301 s signaling and transport, and 70.5 ms microphone publication. The earlier fixture joined clients sequentially. Phase 9 joined in parallel and timed media separately, so the end-to-end difference includes a harness change.

The ICE-TCP relay dropped 47/470, 53/531, and 53/534 media frames in the three weak trials. The browser saw 14.3–25.4% inbound RTP loss and 20–25 ms jitter at sampled moments. The first weak trial began after the last observed admission tokens expired. Opus advertised in-band FEC, the browser reported concealed samples, and its FEC packet counter remained zero. DTX was requested throughout. The weak profile exceeded three seconds on every endpoint. The Phase 8D throttled reference lacked controlled media-frame loss.

| Endpoint | Transport upload | Transport download | RTP upload | RTP download | Total transport | 1 min | 10 min | 1 hour |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Caller | 12.00 kb/s | 15.69 kb/s | 7.48 kb/s | 7.45 kb/s | 27.69 kb/s | 0.208 MB | 2.077 MB | 12.46 MB |
| Recipient | 12.46 kb/s | 16.15 kb/s | 7.69 kb/s | 7.69 kb/s | 28.61 kb/s | 0.215 MB | 2.146 MB | 12.87 MB |

The projections use decimal MB and one steady fake-microphone sample. Transport includes WebRTC overhead and excludes HTTP and signaling. Phase 10 can proceed with disposable engineering. Physical speech intelligibility, real Wi-Fi/mobile switching, hosted audio activation and carrier-dependent acceptance remain open.
