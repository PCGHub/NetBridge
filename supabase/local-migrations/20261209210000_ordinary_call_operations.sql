-- Review candidate. Keep out of hosted CLI staging until authorized.
begin;

alter table netbridge.simulation_wallet add column communication_revision bigint not null default 0;
alter table netbridge.audit_logs add column communication_details jsonb;
alter table netbridge.call_cleanup_lease add column last_healthy_at timestamptz;
grant update (last_healthy_at) on netbridge.call_cleanup_lease to netbridge_call_lease_owner;

-- Even an emergency shutdown while already paused invalidates a pending resume.
create function netbridge.advance_communication_revision()
returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  new.communication_revision := old.communication_revision + 1;
  return new;
end
$$;
revoke all on function netbridge.advance_communication_revision() from public, anon, authenticated, service_role;
create trigger advance_communication_revision before update of communication_paused
  on netbridge.simulation_wallet for each row execute function netbridge.advance_communication_revision();

create function netbridge.report_call_cleanup_health(worker uuid, healthy boolean)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update netbridge.call_cleanup_lease
    set last_healthy_at = case when healthy then clock_timestamp() else null end
    where singleton and holder = worker and login_role = session_user and valid_until > clock_timestamp();
  return found;
end
$$;
revoke all on function netbridge.report_call_cleanup_health(uuid,boolean) from public, anon, authenticated, service_role;
grant execute on function netbridge.report_call_cleanup_health(uuid,boolean) to netbridge_call_cleanup;
grant netbridge_call_lease_owner to current_user with inherit false, set true;
grant create on schema netbridge to netbridge_call_lease_owner;
alter function netbridge.report_call_cleanup_health(uuid,boolean) owner to netbridge_call_lease_owner;
revoke create on schema netbridge from netbridge_call_lease_owner;
revoke netbridge_call_lease_owner from current_user granted by current_user;

create function public.netbridge_manage_ordinary_calls(operation text, expected_revision text default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  actor uuid := auth.uid();
  wallet netbridge.simulation_wallet;
  previous_pause boolean;
  cleanup_ready boolean;
  financial_lockdown boolean;
  outcome text := 'OK';
begin
  if auth.jwt()->>'aal' is distinct from 'aal2' or not exists (
    select from auth.users where id = actor and email_confirmed_at is not null
      and raw_app_meta_data->>'role' = 'admin'
  ) then return null; end if;

  if operation is null or operation not in ('status', 'resume', 'suspend') then return null; end if;
  if operation = 'status' then
    select * into wallet from netbridge.simulation_wallet where singleton;
  else
    select * into wallet from netbridge.simulation_wallet where singleton for update;
  end if;
  if not found then return null; end if;

  previous_pause := wallet.communication_paused;
  cleanup_ready := exists (
    select from netbridge.call_cleanup_lease where singleton
      and last_healthy_at >= clock_timestamp() - interval '20 seconds'
  );
  financial_lockdown := not (wallet.enabled or wallet.api_enabled or wallet.vtpass_enabled);

  if operation = 'resume' then
    if expected_revision is distinct from wallet.communication_revision::text then outcome := 'STALE';
    elsif not cleanup_ready then outcome := 'CLEANUP_UNAVAILABLE';
    elsif not financial_lockdown then outcome := 'FINANCIAL_LOCKDOWN_REQUIRED';
    elsif not previous_pause then outcome := 'UNCHANGED';
    else
      update netbridge.simulation_wallet set communication_paused = false where singleton returning * into wallet;
    end if;
  elsif operation = 'suspend' then
    -- Always serialize suspension, even if already paused.
    update netbridge.simulation_wallet set communication_paused = true where singleton returning * into wallet;
    if previous_pause then outcome := 'UNCHANGED'; end if;
  end if;

  if operation <> 'status' then
    insert into netbridge.audit_logs (actor_id, action, happened_at, communication_details)
      values (actor, 'communication:' || operation, clock_timestamp(), jsonb_build_object(
        'previousPaused', previous_pause, 'newPaused', wallet.communication_paused,
        'revision', wallet.communication_revision::text, 'outcome', outcome
      ));
  end if;

  return jsonb_build_object('outcome', outcome, 'paused', wallet.communication_paused,
    'revision', wallet.communication_revision::text, 'cleanupReady', cleanup_ready,
    'financialLockdown', financial_lockdown);
end
$$;
revoke all on function public.netbridge_manage_ordinary_calls(text,text) from public, anon, authenticated, service_role;
grant execute on function public.netbridge_manage_ordinary_calls(text,text) to authenticated;
commit;
