# Codex handoff — PCGH NetBridge

Repository: https://github.com/PCGHub/NetBridge

The GitHub ChatGPT integration has **read access** but branch creation failed with HTTP 403 `Resource not accessible by integration`. A standalone architecture source package was created offline from the README blueprint. Extract this archive, copy its contents over a fresh checkout **without overwriting the existing README**. Create branch `feat/netbridge-foundation` from main. Verify diff, run `npm install`, `npm run typecheck`, `npm test`, and `npm run build`. Fix issues, add lockfile, commit, push and open a draft PR. Preserve independent simulation-only behavior. No real data purchases or deployments without user approval. Do not modify VoiceBridge or other PCGH repositories. Follow `OUTSTANDING.md` for higher-risk remaining implementation. If any task is blocked, record exact error and move to unrelated tasks; do not fabricate passing tests or deployment links.
