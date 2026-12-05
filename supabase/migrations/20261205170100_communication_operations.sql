create table netbridge.audio_lab_usage (
  user_id uuid not null references auth.users(id),
  session_id uuid not null,
  duration_ms integer not null check (duration_ms between 1 and 1800000),
  transport_bytes bigint not null check (transport_bytes between 0 and 1000000000),
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, session_id)
);
create index audio_lab_usage_created on netbridge.audio_lab_usage (created_at);
alter table netbridge.audio_lab_usage enable row level security;
revoke all on netbridge.audio_lab_usage from public, anon, authenticated;

create function public.netbridge_record_audio_lab(session_id uuid, duration_ms integer, transport_bytes bigint)
returns boolean
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare actor uuid := auth.uid();
begin
  perform 1 from auth.users where id = actor and email_confirmed_at is not null for no key update;
  if not found then return false; end if;
  if session_id is null or duration_ms is null or duration_ms not between 1 and 1800000
    or transport_bytes is null or transport_bytes not between 0 and 1000000000 then return false; end if;
  if exists (select from netbridge.audio_lab_usage u where u.user_id = actor
    and u.session_id = netbridge_record_audio_lab.session_id) then return true; end if;
  if (select count(*) from netbridge.audio_lab_usage u where u.user_id = actor
    and u.created_at >= clock_timestamp() - interval '1 day') >= 100 then return false; end if;
  insert into netbridge.audio_lab_usage values (actor, session_id, duration_ms, transport_bytes);
  return true;
end
$$;

create function public.netbridge_communication_operations(shutdown boolean default false)
returns jsonb
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare actor uuid := auth.uid();
begin
  if auth.jwt()->>'aal' is distinct from 'aal2' or not exists (
    select from auth.users where id = actor and email_confirmed_at is not null
      and raw_app_meta_data->>'role' = 'admin'
  ) then return null; end if;

  if shutdown is true then
    update netbridge.simulation_wallet set enabled = false, api_enabled = false, communication_paused = true where singleton;
    insert into netbridge.audit_logs (actor_id, action) values (actor, 'communication:simulation_shutdown');
  end if;

  return jsonb_build_object(
    'communicationsPaused', (select communication_paused from netbridge.simulation_wallet where singleton),
    'walletEnabled', (select enabled from netbridge.simulation_wallet where singleton),
    'reservationEnabled', (select api_enabled from netbridge.simulation_wallet where singleton),
    'ringing', (select count(*) from netbridge.call_activations where cancelled_at is null
      and accepted_at is null and expires_at > statement_timestamp()),
    'unknownAllocations', (select count(*) from netbridge.simulation_orders where state = 'unknown'),
    'labSessions', (select count(*) from netbridge.audio_lab_usage where created_at >= statement_timestamp() - interval '30 days'),
    'labTransportBytes', (select coalesce(sum(transport_bytes), 0) from netbridge.audio_lab_usage
      where created_at >= statement_timestamp() - interval '30 days'),
    'labDurationMs', (select coalesce(sum(duration_ms), 0) from netbridge.audio_lab_usage
      where created_at >= statement_timestamp() - interval '30 days'),
    'simulatedCapturedKobo', (select coalesce(sum(amount_kobo), 0) from netbridge.simulation_ledger
      where event = 'capture' and created_at >= statement_timestamp() - interval '30 days')
  );
end
$$;

revoke all on function public.netbridge_record_audio_lab(uuid, integer, bigint),
  public.netbridge_communication_operations(boolean) from public, anon, authenticated;
grant execute on function public.netbridge_record_audio_lab(uuid, integer, bigint),
  public.netbridge_communication_operations(boolean) to authenticated;
