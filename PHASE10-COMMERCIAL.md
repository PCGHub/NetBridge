# Phase 10 — Commercial feasibility
Baseline ae8c13a: push CI 47892651888 and PR CI 47892671745 passed. Physical carrier acceptance remains open.


## Canonical planning model

The protected AAL2 dashboard and the Python CLI call the same Phase 10 model. The legacy Python linear example remains available through its original `Inputs` class for historical comparison. Run `python3 -B labs/commercial/model.py` from the repo for the six current projections.

The only measured commercial input is Phase 9's higher endpoint rate, **28.61 kb/s**, or 0.214575 decimal MB/minute. It came from a short disposable WebRTC run and excludes signaling. The 25 MB bundle, ₦50 price, ₦2 provider charge, seven-day validity, payment terms, fraud allowance, operating costs and tiers below are hypothetical. A sandbox quote or simulation price does not establish a commercial carrier rate card.

The model distributes sponsored minutes evenly across the lesser of sponsorship-use days and validity windows in a 30-day month. It rounds bundles separately per window and endpoint and shows unused purchased MB. It includes separate per-allocation fees, one percentage and fixed payment charge per payer each month, fraud reserve, fixed and per-active operations, and editable infrastructure tiers. The target-margin allowance fits only whole bundles in every modeled window. This is a scenario ceiling, subject to actual usage, eligible recipients, approved budgets and risk controls.

Traffic assumes 30% DAU, 10% paying, 5% peak concurrency among DAU, ten media minutes per active endpoint per day, 20 API requests per active user daily, two DB operations per request, a 10× peak traffic factor and 25% media overhead. Planning units use 50 API requests/s, 150 database operations/s, 250 endpoints/SFU and 5 simulated transactions/s per worker as editable sizing assumptions. No linear database scaling or provider quota is implied.

| Registered | DAU | Payers | Peak endpoints | API/day | Peak DB ops/s | Allocations/month | Peak media Mb/s | Media GB/month | API/DB/SFU/worker planning units |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 100 | 30 | 10 | 2 | 600 | 0.14 | 50 | 0.07 | 2.41 | 1/1/1/1 |
| 1,000 | 300 | 100 | 15 | 6,000 | 1.39 | 500 | 0.54 | 24.14 | 1/1/1/1 |
| 10,000 | 3,000 | 1,000 | 150 | 60,000 | 13.89 | 5,000 | 5.36 | 241.40 | 1/1/1/1 |
| 100,000 | 30,000 | 10,000 | 1,500 | 600,000 | 138.89 | 50,000 | 53.64 | 2,413.97 | 2/1/6/1 |
| 500,000 | 150,000 | 50,000 | 7,500 | 3,000,000 | 694.44 | 250,000 | 268.22 | 12,069.84 | 7/5/30/1 |
| 1,000,000 | 300,000 | 100,000 | 15,000 | 6,000,000 | 1,388.89 | 500,000 | 536.44 | 24,139.69 | 14/10/60/1 |

| Registered | Revenue (NGN) | Expenditure (NGN) | Contribution (NGN) | Break-even (NGN/payer) | Minutes at 20% margin |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 10,000 | 25,280 | -15,280 | 2,575.26 | 0 |
| 1,000 | 100,000 | 67,800 | 32,200 | 668.04 | 466 |
| 10,000 | 1,000,000 | 488,000 | 512,000 | 472.16 | 932 |
| 100,000 | 10,000,000 | 4,190,000 | 5,810,000 | 401.03 | 932 |
| 500,000 | 50,000,000 | 20,610,000 | 29,390,000 | 394.02 | 932 |
| 1,000,000 | 100,000,000 | 40,810,000 | 59,190,000 | 389.79 | 932 |

At 1,000 registered, the hypothetical ₦1,000 plan with 100 sponsored minutes yields ₦32,200 operating contribution after modeled expenses. It needs 500 allocations, leaves about 9,818 MB unused, costs ₦13.65 per sponsored call and ₦2.73 per sponsored minute in sponsorship plus fraud, and costs ₦226 per active user or ₦678 per payer including all modeled expenditure. The gross margin and allowance depend on validity, actual demand and contracted charges. At 100 registered the same assumptions lose money and support zero self-funded minutes at the chosen margin.

### Commercial recommendation

Use a metered subscription with a capped sponsored allowance and explicit expiry. Invite-only trials can use a separately funded budget with per-recipient limits. Consider ₦1,000 and a 100-minute cap only as a sensitivity example at the 1,000-user assumptions. Require approved price, fee, eligibility, risk and physical-carrier evidence before quoting the offer. Measure actual churn, usage concentration, expiration, refunds, support, fraud, taxes and acquisition before expanding. Count unresolved provider outcomes against the outstanding budget. Keep hard limits and emergency shutdown in place.

### Reproduce the disposable benchmark

After an optimized build run `NETBRIDGE_TEST_COMMERCIAL_LOAD=true bash tests/browser/run-livekit.sh`. The benchmark uses loopback, mock Auth, disposable PostgreSQL and LiveKit, synthetic recipients and isolated rooms. Worker readiness is advanced locally between requery rounds so service time can be compared independently of configured delays. No external provider is contacted.

### Measured fixture load

Node 24.22.3 and PostgreSQL 17 on a shared cloud runner with four Node-visible logical CPUs. API latency is client wall time. Database latency is psql statement time, including lock waits. Database throughput is whole-batch wall time including client startup. These are short runs, with no production traffic, remote Auth, WAN, or live provider calls.

| Stage | Clients | Operations | Operations/s | p50 ms | p95 ms | p99 ms | Errors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Connectivity probe | 4 | 64 | 137.60 | 14.49 | 108.51 | 123.42 | 0 |
| Connectivity probe | 16 | 256 | 477.59 | 30.74 | 59.20 | 61.61 | 0 |
| Connectivity probe | 64 | 1,024 | 516.99 | 120.76 | 235.07 | 242.08 | 0 |
| Authenticated account, mock Auth | 16 | 256 | 162.67 | 94.29 | 153.56 | 168.78 | 0 |
| Authenticated account, mock Auth | 64 | 1,024 | 171.39 | 339.34 | 515.81 | 564.81 | 0 |
| Invitation and duplicate burst | 16 | 384 | 182.11 | 17.88 | 136.91 | 278.94 | 0 |
| Ready-queue dispatch | 8 | 128 | 122.88 | 20.36 | 80.40 | 102.93 | 0 |
| Requery round 1 | 4 | 64 | 178.46 | 6.37 | 13.05 | 22.18 | 0 |
| Requery round 2 | 4 | 16 | 49.65 | 6.25 | 17.48 | 17.48 | 0 |
| Requery round 3 | 4 | 16 | 62.07 | 11.31 | 18.41 | 18.41 | 0 |
| Requery round 4 | 4 | 16 | 65.45 | 5.67 | 15.28 | 15.28 | 0 |

There were 192 distinct invitations and 192 replays. The budget allowed 128 reserves, so 64 invitations intentionally received no allocation. The ready queue dispatched all 128, then settled 80 captures and 32 releases. Sixteen unresolved orders retained their holds after the fourth requery, leaving zero eligible work. Budget denials and retained uncertain outcomes are expected policy results. The API generator reached 153 MiB RSS and used about 1.0 CPU-second in the 64-client authenticated run. Docker reported 226.8% CPU and 3.79 GiB for a dispatch-stage snapshot. The invitation-stage snapshot exceeded Node-visible CPU count, so Docker aggregate snapshots should not be used to size individual processes on this runner.

The isolated SFU run admitted four endpoints across two simultaneous rooms at 2.28 endpoints/s. Individual times to bidirectional RTP were 1,668, 1,706, 1,713, and 1,747 ms, with p50/p95/p99 of 1,706/1,747/1,747 ms and zero failures. Docker reported 41.24% CPU and 809.6 MiB at the sample point. The four-endpoint sample verifies overlap. It does not estimate saturation or tail latency beyond these observations. This fixture isolates the SFU from authenticated application admission, which the separate two-client LiveKit suite exercises.

### Scaling and release gates

- Start an authorized preview ramp at or below the 16-client authenticated fixture level. Investigate Auth calls and request queuing before increasing load. The 64-client run added about 5% account throughput while more than tripling p95. Confirm an authorized environment's actual latency and error budget before changing this gate.
- Keep the financial wallet lock and monitor its waits, reservation timeouts, ready queue age and unresolved balance. Increase worker concurrency only when controlled draining shows improved throughput and settlement invariants still hold. More workers cannot parallelize the same wallet lock. Consider redesign only after the lock becomes a measured sustained limit.
- Load-test SFU endpoint concurrency, egress and recovery independently of HTTP. Size from measured endpoint quality and headroom, and test sustained rather than only burst capacity.
- Phase 11 can proceed with protected, simulation-only Preview validation. External carrier rates, provider production rate limits, hosted worker and schema authorization, real devices and actual zero-data acceptance remain outstanding. Keep sponsored plans and live transactions gated.
