-- Review candidate. Single creation attempt per immutable call UUID.
begin;
create role netbridge_call_claim_owner nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role netbridge_call_lease_owner nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema netbridge to netbridge_call_claim_owner, netbridge_call_lease_owner;

alter table netbridge.call_activations add column media_room_claimed_at timestamptz;
-- The deployment role can call the Supabase Auth helper but cannot delegate it.
-- Expose only the request actor to the restricted claim owner.
create function netbridge.call_claim_actor()
returns uuid language sql stable security definer set search_path = pg_catalog, pg_temp
as $$ select auth.uid() $$;
revoke all on function netbridge.call_claim_actor() from public, anon, authenticated, service_role;
grant usage on schema public to netbridge_call_claim_owner;
grant execute on function netbridge.call_claim_actor(), public.netbridge_call_state() to netbridge_call_claim_owner;
grant select (id, caller_id, recipient_id, accepted_at, cancelled_at, expired_at, expires_at, media_room_claimed_at),
  update (media_room_claimed_at) on netbridge.call_activations to netbridge_call_claim_owner;
grant insert (actor_id, action, target_id) on netbridge.audit_logs to netbridge_call_claim_owner;
create policy call_claim_read on netbridge.call_activations for select to netbridge_call_claim_owner
  using (netbridge.call_claim_actor() in (caller_id, recipient_id));
create policy call_claim_write on netbridge.call_activations for update to netbridge_call_claim_owner
  using (netbridge.call_claim_actor() in (caller_id, recipient_id)) with check (netbridge.call_claim_actor() in (caller_id, recipient_id));
create policy call_claim_audit on netbridge.audit_logs for insert to netbridge_call_claim_owner
  with check (actor_id = netbridge.call_claim_actor() and action = 'communication:media_room_claimed');

create function public.netbridge_claim_media_room(call_id uuid)
returns text language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  actor uuid := netbridge.call_claim_actor();
  claimed_at timestamptz;
  state jsonb;
begin
  if actor is null or call_id is null then return 'DENIED'; end if;

  -- Reuse the verified-account boundary, including the authoritative pause state.
  -- The claim owner has no direct grants on auth.users, the wallet or orders.
  state := public.netbridge_call_state();
  if not exists (select from jsonb_array_elements(state->'calls') as call
    where call->>'id' = call_id::text and call->>'state' = 'accepted') then return 'DENIED'; end if;

  -- Terminal transitions lock the same row. This function never locks the wallet.
  select media_room_claimed_at into claimed_at from netbridge.call_activations
    where id=call_id and actor in (caller_id, recipient_id)
      and cancelled_at is null and expired_at is null and accepted_at is not null
      and expires_at > clock_timestamp() for update;
  if not found then return 'DENIED'; end if;
  -- The predicate above might have been evaluated before waiting for the row lock.
  if not exists (select from netbridge.call_activations where id=call_id and expires_at > clock_timestamp())
    then return 'DENIED'; end if;
  if claimed_at is not null then return 'EXISTING'; end if;
  update netbridge.call_activations set media_room_claimed_at=clock_timestamp() where id=call_id;
  insert into netbridge.audit_logs(actor_id,action,target_id) values(actor,'communication:media_room_claimed',call_id::text);
  return 'CREATE';
end
$$;
revoke all on function public.netbridge_claim_media_room(uuid) from public, anon, authenticated, service_role;
grant execute on function public.netbridge_claim_media_room(uuid) to authenticated;
grant netbridge_call_claim_owner to current_user with inherit false, set true;
grant create on schema public to netbridge_call_claim_owner;
alter function public.netbridge_claim_media_room(uuid) owner to netbridge_call_claim_owner;
revoke create on schema public from netbridge_call_claim_owner;
revoke netbridge_call_claim_owner from current_user granted by current_user;

create table netbridge.call_cleanup_lease (
  singleton boolean primary key default true check (singleton),
  holder uuid,
  login_role name,
  valid_until timestamptz not null default '-infinity',
  check ((holder is null) = (login_role is null))
);
insert into netbridge.call_cleanup_lease default values;
alter table netbridge.call_cleanup_lease enable row level security;
alter table netbridge.call_cleanup_lease force row level security;
revoke all on netbridge.call_cleanup_lease from public, anon, authenticated, service_role, netbridge_call_cleanup;
grant select, update (holder, login_role, valid_until) on netbridge.call_cleanup_lease to netbridge_call_lease_owner;
create policy call_lease_owner_read on netbridge.call_cleanup_lease for select to netbridge_call_lease_owner using (true);
create policy call_lease_owner_write on netbridge.call_cleanup_lease
  for update to netbridge_call_lease_owner using (true) with check (true);
grant select (id, cancelled_at, expired_at, expires_at) on netbridge.call_activations to netbridge_call_lease_owner;
create policy terminal_call_room_read on netbridge.call_activations for select to netbridge_call_lease_owner
  using (cancelled_at is not null or expired_at is not null or expires_at <= statement_timestamp());

create function netbridge.claim_call_cleanup_lease(worker uuid, release boolean default false)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if worker is null or release is null then return false; end if;
  update netbridge.call_cleanup_lease
    set holder = case when release then null else worker end,
        login_role = case when release then null else session_user end,
        valid_until = case when release then '-infinity' else clock_timestamp() + interval '90 seconds' end
    where singleton and ((holder=worker and login_role=session_user)
      or (not release and valid_until <= clock_timestamp()));
  return found;
end
$$;

create function netbridge.terminal_call_rooms(worker uuid, candidates uuid[])
returns setof uuid
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select a.id from netbridge.call_activations a
    where cardinality(candidates) between 1 and 20 and a.id = any(candidates)
      and (a.cancelled_at is not null or a.expired_at is not null or a.expires_at <= statement_timestamp())
      and exists (select from netbridge.call_cleanup_lease
        where singleton and holder=worker and login_role=session_user and valid_until > statement_timestamp())
$$;

revoke all on function netbridge.claim_call_cleanup_lease(uuid,boolean), netbridge.terminal_call_rooms(uuid,uuid[])
  from public, anon, authenticated, service_role;
grant execute on function netbridge.claim_call_cleanup_lease(uuid,boolean), netbridge.terminal_call_rooms(uuid,uuid[])
  to netbridge_call_cleanup;
grant netbridge_call_lease_owner to current_user with inherit false, set true;
grant create on schema netbridge to netbridge_call_lease_owner;
alter function netbridge.claim_call_cleanup_lease(uuid,boolean) owner to netbridge_call_lease_owner;
alter function netbridge.terminal_call_rooms(uuid,uuid[]) owner to netbridge_call_lease_owner;
revoke create on schema netbridge from netbridge_call_lease_owner;
revoke netbridge_call_lease_owner from current_user granted by current_user;
commit;
