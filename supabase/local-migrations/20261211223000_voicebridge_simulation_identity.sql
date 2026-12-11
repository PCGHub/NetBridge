-- Explicit operator-approved links to existing simulator accounts. Apply in an
-- isolated NetBridge environment after reviewing the deployed migration history.
create table netbridge.voicebridge_simulation_identities (
  issuer text not null check (issuer ~ '^https://[a-zA-Z0-9.-]+/auth/v1$'),
  subject uuid not null,
  netbridge_user_id uuid not null references auth.users(id) on delete cascade,
  linked_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (issuer, subject),
  unique (netbridge_user_id),
  check (revoked_at is null or revoked_at >= linked_at)
);

alter table netbridge.voicebridge_simulation_identities enable row level security;
revoke all on netbridge.voicebridge_simulation_identities from public, anon, authenticated, service_role;

-- Only a trusted server may pass an issuer/subject already verified by VoiceBridge.
-- Wrong owner, unlinked/revoked subject and missing order all return zero rows.
create function public.netbridge_read_voicebridge_simulation_order(
  verified_issuer text,
  verified_subject uuid,
  requested_order uuid
)
returns table (id uuid, product_id text, state text, created_at timestamptz)
language sql stable security definer
set search_path = pg_catalog
as $$
  select o.id, o.product_id, o.state, o.created_at
  from netbridge.voicebridge_simulation_identities as link
  join netbridge.simulation_orders as o on o.user_id = link.netbridge_user_id
  where link.issuer = verified_issuer
    and link.subject = verified_subject
    and link.revoked_at is null
    and o.id = requested_order;
$$;

revoke all on function public.netbridge_read_voicebridge_simulation_order(text, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.netbridge_read_voicebridge_simulation_order(text, uuid, uuid)
  to service_role;
