# NetBridge system architecture (foundation v0.1)

```mermaid
flowchart TD
  A[User browser or future mobile client] --> B[Next.js dashboard]
  B --> C[Connectivity observation engine]
  B --> D[Authenticated REST API - currently gated]
  D --> E[Eligibility and consent gate]
  E --> F[Atomic budget reservation - future server transaction]
  F --> G[Idempotent allocation state machine]
  G --> H[Provider gateway]
  H --> I[Simulation adapter - implemented]
  H -.-> J[Approved live adapter - not implemented]
  G --> K[(Dedicated NetBridge PostgreSQL)]
  F --> K
  D --> L[WebRTC/Opus laboratory - future]
  M[Admin security and kill switch - future] --> D
```

## Package boundaries

- `apps/web`: independent PCGH-blue Next.js responsive lab UI and safety-closed REST scaffolds.
- `packages/core`: pure network assessment, budget ceiling validator, idempotency format, status transition rules and audio target mapping.
- `packages/provider-sim`: idempotent *in-memory* simulation adapter; illustrative fake bundles; no external requests.
- `supabase/migrations`: isolated NetBridge schema with tight default privileges and explicit RLS enablement; no production installation performed.
- `.github/workflows`: proposed CI checks.

## Trust boundaries

1. Browser diagnostics are *advisory*: online state alone does not verify reachability; effective connection type is optional and cannot select networks.
2. All actual purchase actions must be performed by a trusted server with verified auth, ownership, consent, admin allowance, allocation limits and atomic database funds reservation.
3. Only an authenticated server should reach provider adapters. Provider credentials must remain server-side, not in client bundles or database public metadata.
4. Budget accounting requires PostgreSQL transactional row locks and unique keys; client-side checks and the in-memory simulator **must not** control real funds.
5. Provider response `unknown` must be reconciled with the original reference, not automatically retried. Signed webhook verification and event replay dedupe are required for production.
6. No calling integration, cellular control, real purchase, deployment or independent database was performed.

## Allocation lifecycle

`requested → eligibility_verified → budget_reserved → submitted → pending → delivered` (or `unknown` / `failed` / `expired` with reconciliation and releases). Reserve in a single DB transaction *before* contacting the provider; settle only on verified delivery; reconcile uncertain states without purchasing again.

## Hosting boundary

No paid provisioning. A preview would need new separate Supabase credentials; dedicated deployment; verified authorization; explicit confirmation before real spending. Existing PCGH properties untouched.
