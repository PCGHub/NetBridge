# Render deployment for the NetBridge call cleanup worker

The worker uses a dedicated Docker image and a Render Starter background worker definition. This repository includes a deployment template only. Creating or synchronizing a Render Blueprint can provision a billable service. Leave that step pending until approved. Confirm that the Starter quote and all incremental charges fit the **$10/month** cap before creating anything. One Starter instance has historically been listed at about $7/month. The current account quote is authoritative. Use no paid add-ons or persistent disk. [Render pricing](https://render.com/pricing)

## Build and verify locally

```sh
docker build -f Dockerfile.cleanup -t netbridge-cleanup:local .
NETBRIDGE_SKIP_CLEANUP_BUILD=true bash tests/docker/call-cleanup.sh
```

The image runs Node.js 24 and PostgreSQL client tools as the built-in non-root `node` user. The entrypoint uses exec form so Node receives SIGTERM directly. The dedicated worker workspace installs only its locked LiveKit SDK dependency tree with `npm ci`. The build context allowlist excludes local environment files, Git metadata and cloud configuration. The image exposes no ports and requires no writable volume. The disposable test runs with a read-only root filesystem and no capabilities.

When a managed build proxy requires its own CA, pass the CA as an optional BuildKit secret with `docker build --secret id=npm_ca,src=/path/to/approved-ca.pem -f Dockerfile.cleanup -t netbridge-cleanup:local .`. This preserves TLS verification and does not add the CA to any image layer.

## Runtime environment

| Setting | Value or source |
| --- | --- |
| `NETBRIDGE_LIVEKIT_MANAGED_ROOMS`, `NETBRIDGE_CALL_CLEANUP_ENABLED` | Leave both `false` until final authorization. The image refuses to start with either gate off. |
| `NETBRIDGE_LIVEKIT_URL` | Approved independent NetBridge LiveKit Cloud `wss://` URL. |
| `NETBRIDGE_LIVEKIT_API_KEY`, `NETBRIDGE_LIVEKIT_API_SECRET` | Render runtime secrets from the independent LiveKit project. |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` | Approved NetBridge Dev connection and dedicated login with membership in `netbridge_call_cleanup` only. Use the port appropriate to the approved endpoint. |
| `PGPASSWORD` | Runtime secret for the dedicated login. Alternatively use `PGPASSFILE` with a worker-readable file restricted to mode 0600. |
| `PGSSLMODE`, `PGSSLROOTCERT` | `verify-full` by default with the system CA bundle. If the approved endpoint requires its own CA, provide the CA as a Render secret file and set `PGSSLROOTCERT` to that path. |

Enter secrets at runtime through Render. Keep them out of Docker build arguments, the Blueprint, Git and logs. The loopback fixture uses throwaway credentials and relaxes connection settings only in its network-isolated test namespace. Hosted hostname and trust-chain validation remain rollout checks.

## Stage the configuration after approval

1. Review the [managed call rooms security package](../supabase/review/MANAGED-CALL-ROOMS.md) with the database owner. Verify the authorized PostgreSQL endpoint, dedicated cleanup login and its least-privilege grants. Confirm the LiveKit project and disabled room auto-creation against the [activation checklist](../COMMUNICATION-LAB.md#managed-livekit-cloud-activation-checklist).
2. Review [render.cleanup.yaml](../render.cleanup.yaml) with the Render workspace owner. After approval, select that Blueprint path or create a Docker Background Worker with the same settings. Use `feat/netbridge-foundation`, the repository root as Docker context, and `Dockerfile.cleanup`. Use Starter, one instance, manual deploys and a 30-second shutdown allowance. Do not sync the Blueprint just to preview its settings.
3. The disabled image exits immediately. Keep the service unprovisioned until the approved activation window, or keep an authorized provisioned service suspended while the flags are off to avoid a restart loop. Set only the approved worker runtime secrets and flags when activation is authorized. Preview audio admission has its own separate approval.
4. Check logs for `call_cleanup_health` with `status: ok` and monitor for prolonged degradation or a missing heartbeat for 90 seconds. Background workers have no HTTP health check. Render supervises the process. The database lease prevents deployment overlap from processing rooms concurrently and expires after 90 seconds after an unclean exit.
5. Verify deletion, token replay rejection, and graceful deploy or stop against approved NetBridge fixtures. If a rollout must stop, disable Preview admission separately and suspend the worker when outstanding terminal rooms have been reconciled.
