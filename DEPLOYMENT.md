# Preview-only deployment checklist

- Import branch into GitHub after write-access issue resolved.
- Run `npm install && npm run typecheck && npm test && npm run build`.
- For read-only simulated demo, deploy Next.js application with `apps/web` as workspace application and root npm workspace installation; do not set any provider live key.
- Provision nothing paid without approval. A real auth/ledger preview requires a **new** dedicated NetBridge Supabase environment and secure secret handling.
- Validate health and simulation-only labeling, API blocks and no cross-project credentials.
- No preview URL exists yet; deployment not performed.
