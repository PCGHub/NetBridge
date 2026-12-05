-- Invitations and allocations are simulation-only. No provider calls are introduced.
alter table netbridge.simulation_wallet add column communication_paused boolean not null default false;

create table netbridge.call_activations (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references auth.users(id),
  recipient_id uuid not null references auth.users(id),
  request_key uuid not null,
  order_id uuid unique references netbridge.simulation_orders(id),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default clock_timestamp() + interval '2 minutes',
  accepted_at timestamptz,
  cancelled_at timestamptz,
  expired_at timestamptz,
  check (caller_id <> recipient_id),
  unique (caller_id, request_key)
);
create index call_activations_recipient on netbridge.call_activations (recipient_id, created_at desc);
create index call_activations_expiry on netbridge.call_activations (expires_at)
  where cancelled_at is null and expired_at is null;
create table netbridge.call_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  seen_at timestamptz not null
);
alter table netbridge.call_activations enable row level security;
alter table netbridge.call_presence enable row level security;
revoke all on netbridge.call_activations, netbridge.call_presence from public, anon, authenticated;

create function public.netbridge_call_state()
returns jsonb
language sql stable security definer set search_path = pg_catalog as $$
  select jsonb_build_object('address', u.id, 'calls', coalesce((
    select jsonb_agg(to_jsonb(recent) order by recent.created_at desc, recent.id desc)
    from (
      select a.id, a.caller_id = u.id as outgoing, a.created_at, a.expires_at,
        coalesce(p.seen_at > statement_timestamp() - interval '40 seconds', false) as recipient_reachable,
        o.state as allocation_state,
        case when a.cancelled_at is not null then 'cancelled'
             when a.expired_at is not null or a.expires_at <= statement_timestamp() then 'expired'
             when (select communication_paused from netbridge.simulation_wallet where singleton) then 'paused'
             when a.accepted_at is not null then 'accepted'
             else 'ringing' end as state
      from netbridge.call_activations a
      left join netbridge.call_presence p on p.user_id = a.recipient_id
      left join netbridge.simulation_orders o on o.id = a.order_id
      where u.id in (a.caller_id, a.recipient_id)
      order by a.created_at desc, a.id desc limit 25
    ) recent
  ), '[]'::jsonb))
  from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create function public.netbridge_call_action(action text, target uuid default null, request_key uuid default null)
returns text
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare
  actor uuid := auth.uid();
  activation netbridge.call_activations;
  allocation netbridge.simulation_orders;
  wallet netbridge.simulation_wallet;
begin
  if actor is null or not exists (select from auth.users where id = actor and email_confirmed_at is not null)
    then return 'UNAUTHORIZED'; end if;

  if action = 'presence' then
    insert into netbridge.call_presence as p (user_id, seen_at) values (actor, clock_timestamp())
      on conflict (user_id) do update set seen_at = excluded.seen_at
      where p.seen_at < excluded.seen_at - interval '10 seconds';
    return 'OK';
  end if;

  -- All financial transitions use the same lock order as the simulation worker.
  select * into strict wallet from netbridge.simulation_wallet where singleton for update;

  if wallet.communication_paused and action in ('invite', 'accept') then return 'PAUSED'; end if;

  if action = 'invite' then
    if target is null or target = actor or request_key is null then return 'DENIED'; end if;
    select * into activation from netbridge.call_activations a
      where a.caller_id = actor and a.request_key = netbridge_call_action.request_key;
    if found then
      if activation.recipient_id <> target then return 'IDEMPOTENCY_CONFLICT'; end if;
      return 'OK';
    end if;
    if (select count(*) from netbridge.call_activations where caller_id = actor
      and created_at > clock_timestamp() - interval '1 minute') >= 5 then return 'RATE_LIMIT'; end if;
    if not exists (select from auth.users where id = target and email_confirmed_at is not null) then return 'DENIED'; end if;
    if exists (select from netbridge.call_activations where caller_id = actor and recipient_id = target
      and cancelled_at is null and accepted_at is null and expires_at > clock_timestamp()) then return 'ALREADY_RINGING'; end if;

    insert into netbridge.call_activations (caller_id, recipient_id, request_key)
      values (actor, target, netbridge_call_action.request_key) returning * into activation;

    -- Only a verified, opted-in recipient can receive a synthetic allocation.
    -- Do not disclose recipient eligibility or budget failures to the caller.
    if wallet.enabled and wallet.api_enabled and not exists (
      select from netbridge.call_presence where user_id = target and seen_at > clock_timestamp() - interval '40 seconds'
    ) then
      begin
        allocation := netbridge.reserve_simulation(target, 'call-' || activation.id::text, 'sim-mtn-100', 'success');
        update netbridge.call_activations set order_id = allocation.id where id = activation.id;
      exception when raise_exception then
        if sqlerrm not in ('SIMULATION_DENIED', 'SIMULATION_LIMIT', 'SIMULATION_COOLDOWN') then raise; end if;
      end;
    end if;

  elsif action in ('accept', 'cancel') then
    select * into activation from netbridge.call_activations
      where id = target and actor in (caller_id, recipient_id) for update;
    if not found then return 'DENIED'; end if;
    if activation.cancelled_at is not null then
      if action = 'cancel' then return 'OK'; end if;
      return 'DENIED';
    end if;
    if activation.expired_at is not null or activation.expires_at <= clock_timestamp() then return 'EXPIRED'; end if;
    if action = 'accept' then
      if actor <> activation.recipient_id or not exists (
        select from netbridge.call_presence where user_id = actor and seen_at > clock_timestamp() - interval '40 seconds'
      ) then return 'DENIED'; end if;
      if activation.accepted_at is not null then return 'OK'; end if;
      update netbridge.call_activations set accepted_at = clock_timestamp(),
        expires_at = clock_timestamp() + interval '30 minutes' where id = target;
    else
      update netbridge.call_activations set cancelled_at = clock_timestamp() where id = target;
    end if;
    -- A genuinely reachable recipient no longer needs a queued allocation.
    if exists (select from netbridge.simulation_orders where id = activation.order_id and state in ('reserved','pending')) then
      perform netbridge.settle_simulation(activation.order_id, 'failed');
    end if;
  else
    return 'INVALID_ACTION';
  end if;

  insert into netbridge.audit_logs (actor_id, action, target_id)
    values (actor, 'call_activation:' || netbridge_call_action.action, activation.id::text);
  return 'OK';
end
$$;

-- The supervised simulation worker sweeps expiry before processing each order.
-- Unknown and settled orders are left alone for reconciliation.
create function netbridge.expire_call_activations()
returns integer
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare
  activation netbridge.call_activations;
  swept integer := 0;
begin
  perform 1 from netbridge.simulation_wallet where singleton for update;
  for activation in select * from netbridge.call_activations
    where expired_at is null and cancelled_at is null and expires_at <= clock_timestamp()
    order by expires_at limit 100 for update
  loop
    update netbridge.call_activations set expired_at = clock_timestamp() where id = activation.id;
    if exists (select from netbridge.simulation_orders where id = activation.order_id and state in ('reserved','pending')) then
      perform netbridge.settle_simulation(activation.order_id, 'failed');
    end if;
    swept := swept + 1;
  end loop;
  return swept;
end
$$;

-- Keep the sweep and queue selection under one wallet lock. Drain older
-- expirations before dispatch if a sweep reached its limit.
create function netbridge.process_communication_queue()
returns uuid
language plpgsql volatile security definer set search_path = pg_catalog as $$
begin
  if netbridge.expire_call_activations() = 100 then return null; end if;
  return (netbridge.process_simulation()).id;
end
$$;

revoke all on function public.netbridge_call_state(), public.netbridge_call_action(text, uuid, uuid),
  netbridge.expire_call_activations(), netbridge.process_communication_queue() from public, anon, authenticated;
grant execute on function public.netbridge_call_state(), public.netbridge_call_action(text, uuid, uuid) to authenticated;
grant execute on function netbridge.expire_call_activations(), netbridge.process_communication_queue() to netbridge_simulation_worker;
