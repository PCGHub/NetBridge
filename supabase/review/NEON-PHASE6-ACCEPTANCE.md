# Dedicated Neon Phase 6 simulation database

This is **not** a new user-facing backend or a migration of NetBridge Dev. The
Neon database contains only the isolated sponsorship simulation. VoiceBridge
still authenticates users using its own Supabase identity system and owns calls.

## Fresh project only

Choose a Free Neon project (PostgreSQL 17 or later; 18.7 was verified). Create
an empty database named `phase6_acceptance`. Do not use an existing project or
copy real account data. Use the project owner directly with verified TLS, never
an application connection. The staged SQL rejects a shared or non-empty cluster
and names other than `phase6_*`.

```sh
python3 scripts/render-neon-phase6-bootstrap.py > /tmp/phase6-neon-bootstrap.sql
# PGDATABASE is the direct, TLS-verified admin connection string; keep it secret.
psql -X -v ON_ERROR_STOP=1 -f /tmp/phase6-neon-bootstrap.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/checks/verify.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/checks/advisor-hardening.sql
```

The renderer applies the 20 reviewed sources in order (12 baseline and eight
local review migrations). The original migrations and review checksums stay
unchanged. Only three `SET TRUE, INHERIT FALSE` role memberships are added for
the migration operator so managed PostgreSQL can transfer ownership of
restricted functions. Never grant these roles to a runtime login. The dummy
`auth` schema and event helper are the same as the local fixture; they do not
constitute actual authentication. The simulator must not be exposed via a Data
API or client credentials. All 32 NetBridge tables have RLS enabled.

## Runtime login and controlled acceptance

After ownership is claimed, create (or enable the prepared NOLOGIN) PostgreSQL
role `netbridge_voicebridge_preview` with a securely generated password and grant only `netbridge_voicebridge_simulation_bridge` with inherit true and set false.
Never send the password to a browser or commit it. Confirm the role cannot
select or modify the wallet/orders; use the direct URL server-side. Start with
simulation, API and VTpass flags false, communication paused, zero live
providers and no real user mappings. Only seed synthetic accounts and enable
simulated operations in a dedicated controlled test window.

A separate isolated **VoiceBridge acceptance database** with Supabase-compatible
authenticated call lifecycle/RPC and the staged outbox is still required. The
NetBridge Neon database alone cannot satisfy that gate; do not apply the
outbox to the shared Supabase account database. The VoiceBridge review branch
requires an explicit matching acceptance Supabase origin, scoped database name,
Preview mode and feature flag. Test persistence, delayed acknowledgement,
ordinary/translated call separation, terminal ordering, least privilege and
network interruption before signing off. At the end disable all simulation
switches, pause communication and confirm zero live purchase activity.

For free-tier acceptance use short, authenticated maintenance invocations only
during the operator's test window. Do not schedule constant polling; Free Neon
scales to zero and has a monthly compute allowance. The direct PostgreSQL
connection with verified TLS and cold-start behavior must be measured from the
pinned dedicated Preview; HTTPS SQL migration success is not that check.
