# PCGH NetBridge recovery

- Repository https://github.com/PCGHub/NetBridge
- Branch `feat/netbridge-foundation`, draft PR https://github.com/PCGHub/NetBridge/pull/1
- Baseline and last verified application commit `315589fa10b983a6d1693330b209da6a8a05a300`. Both hosted verify jobs succeeded.
- Working directory `/workspace/NetBridge`. Use `git log -3 --oneline`, `git status --short`, and `git ls-remote origin refs/heads/feat/netbridge-foundation` to resolve the current checkpoint and pushed SHA.
- Current work covers phases 3–4 first. All nine supplied archives were inspected, including prototype source. The foundation README and existing fail-closed APIs are the baseline.
- Install and test with Node.js 24, `npm ci`, `npm run typecheck`, `npm test`, `npm audit --audit-level=moderate`, and `npm run build`.
- Preview variables are `NETBRIDGE_SIMULATION_ONLY` and `NETBRIDGE_ENABLE_SPONSORSHIP_WRITES`. This checkpoint adds no credential requirements and makes no new database changes.
- Hosted database creation, live purchases, production deployment and VoiceBridge changes are out of scope. No hosted credentials or physical proof have been established.
- This checkpoint changes this file and DEVELOPMENT-PROGRESS.json. Check the working tree before resuming.
- Next action: implement and validate the shared reachability probe and transactional simulation storage against disposable PostgreSQL.
