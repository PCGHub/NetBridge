-- Review candidate. Single creation attempt per immutable call UUID.
alter table netbridge.call_activations add column media_room_claimed_at timestamptz;
create function public.netbridge_claim_media_room(call_id uuid)
returns text language plpgsql security definer set search_path = pg_catalog as $$
declare
  activation netbridge.call_activations;
  actor uuid := auth.uid();
begin
  if not exists (select from auth.users where id=actor and email_confirmed_at is not null) then
    return 'DENIED';
  end if;
  -- Same ordering as cancellation and administrative shutdown.
  perform 1 from netbridge.simulation_wallet where singleton and not communication_paused for update;
  if not found then return 'DENIED'; end if;
  select * into activation from netbridge.call_activations where id=call_id
    and actor in (caller_id, recipient_id) for update;
  if not found or activation.cancelled_at is not null or activation.expired_at is not null
    or activation.accepted_at is null or activation.expires_at <= clock_timestamp() then return 'DENIED'; end if;
  if activation.media_room_claimed_at is not null then return 'EXISTING'; end if;
  update netbridge.call_activations set media_room_claimed_at=clock_timestamp() where id=call_id;
  insert into netbridge.audit_logs(actor_id,action,target_id) values(actor,'communication:media_room_claimed',call_id::text);
  return 'CREATE';
end
$$;
revoke all on function public.netbridge_claim_media_room(uuid) from public, anon, authenticated, service_role;
grant execute on function public.netbridge_claim_media_room(uuid) to authenticated;

create table netbridge.call_cleanup_lease (
  singleton boolean primary key default true check (singleton),
  holder uuid,
  valid_until timestamptz not null default '-infinity'
);
alter table netbridge.call_cleanup_lease enable row level security;
revoke all on netbridge.call_cleanup_lease from public, anon, authenticated, service_role;
insert into netbridge.call_cleanup_lease default values;
create function netbridge.claim_call_cleanup_lease(worker uuid, release boolean default false)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
begin
  if worker is null then return false; end if;
  update netbridge.call_cleanup_lease
    set holder = case when release then null else worker end,
        valid_until = case when release then '-infinity' else clock_timestamp() + interval '90 seconds' end
    where singleton and (holder=worker or (not release and valid_until <= clock_timestamp()));
  return found;
end
$$;
revoke all on function netbridge.claim_call_cleanup_lease(uuid,boolean) from public, anon, authenticated, service_role;
grant execute on function netbridge.claim_call_cleanup_lease(uuid,boolean) to netbridge_call_cleanup;
