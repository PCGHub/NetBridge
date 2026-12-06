-- Candidate migration: apply only to isolated development fixtures for Phase 6.
-- No observations or catalogue quotes are seeded, and existing switches stay off.
create table netbridge.simulated_data_observations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  carrier text not null check (carrier in ('MTN','GLO','AIRTEL','9MOBILE')),
  connectivity text not null check (connectivity in ('data_unavailable','online','offline','unknown')),
  balance_mb integer check (balance_mb >= 0),
  observed_at timestamptz not null
);
create table netbridge.simulated_data_quotes (
  id uuid primary key default gen_random_uuid(),
  product_id text not null check (product_id in ('sim-mtn-100','sim-glo-100')),
  carrier text not null check (carrier in ('MTN','GLO','AIRTEL','9MOBILE')),
  coverage text not null check (coverage in ('unrestricted','restricted')),
  amount_kobo integer not null check (amount_kobo > 0),
  expires_at timestamptz not null,
  check ((product_id = 'sim-mtn-100' and carrier = 'MTN') or (product_id = 'sim-glo-100' and carrier = 'GLO'))
);
alter table netbridge.call_activations
  add column simulation_quote_id uuid references netbridge.simulated_data_quotes(id);
create index call_activations_simulation_quote_idx on netbridge.call_activations(simulation_quote_id);

alter table netbridge.simulated_data_observations enable row level security;
alter table netbridge.simulated_data_quotes enable row level security;
revoke all on netbridge.simulated_data_observations, netbridge.simulated_data_quotes
  from public, anon, authenticated, service_role, netbridge_simulation_worker;

create function netbridge.simulated_call_needs_data(recipient uuid, evaluated_at timestamptz)
returns boolean
language sql stable set search_path = pg_catalog as $$
  select exists (
    select from netbridge.simulated_data_observations d where d.user_id = recipient
      and d.connectivity = 'data_unavailable' and d.balance_mb = 0
      and d.observed_at <= evaluated_at and d.observed_at > evaluated_at - interval '60 seconds'
  ) and not exists (
    select from netbridge.call_presence p where p.user_id = recipient
      and p.seen_at > evaluated_at - interval '40 seconds'
  );
$$;

create function netbridge.allocate_simulated_call_data(invitation uuid)
returns text
language plpgsql volatile set search_path = pg_catalog as $$
declare
  wallet netbridge.simulation_wallet;
  activation netbridge.call_activations;
  quote netbridge.simulated_data_quotes;
  allocation netbridge.simulation_orders;
  evaluated_at timestamptz;
begin
  select * into strict wallet from netbridge.simulation_wallet where singleton for update;
  if not wallet.enabled or not wallet.api_enabled or wallet.communication_paused then return 'DISABLED'; end if;
  select * into activation from netbridge.call_activations where id = invitation for update;
  evaluated_at := clock_timestamp();
  if not found or activation.expires_at <= evaluated_at or activation.cancelled_at is not null
    or activation.expired_at is not null or activation.accepted_at is not null then return 'INACTIVE'; end if;
  if activation.order_id is not null then return 'EXISTING'; end if;
  if not netbridge.simulated_call_needs_data(activation.recipient_id, evaluated_at) then return 'NO_VERIFIED_NEED'; end if;

  -- Reuse the fixed 10,000-kobo price in the existing reservation engine.
  select q.* into quote from netbridge.simulated_data_quotes q
    join netbridge.simulated_data_observations d on d.user_id = activation.recipient_id and d.carrier = q.carrier
    where q.coverage = 'unrestricted' and q.amount_kobo = 10000 and q.expires_at > evaluated_at
      and d.connectivity = 'data_unavailable' and d.balance_mb = 0
      and d.observed_at <= evaluated_at and d.observed_at > evaluated_at - interval '60 seconds'
    order by q.expires_at desc, q.id limit 1 for share of q, d;
  if not found then return 'NO_APPROVED_QUOTE'; end if;

  begin
    allocation := netbridge.reserve_simulation(activation.recipient_id, 'call-' || activation.id::text,
      quote.product_id, 'success');
  exception when raise_exception then
    if sqlerrm in ('SIMULATION_DENIED','SIMULATION_LIMIT','SIMULATION_COOLDOWN') then return sqlerrm; end if;
    raise;
  end;
  update netbridge.call_activations set order_id = allocation.id, simulation_quote_id = quote.id where id = invitation;
  return 'RESERVED';
end
$$;

create or replace function public.netbridge_call_action(action text, target uuid default null, request_key uuid default null)
returns text
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare
  actor uuid := auth.uid();
  activation netbridge.call_activations;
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

    perform netbridge.allocate_simulated_call_data(activation.id);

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

-- Revalidate the exact order selected by the existing worker before settlement.
create or replace function netbridge.process_simulation()
returns netbridge.simulation_orders
language plpgsql volatile security definer set search_path = pg_catalog, netbridge
as $$
declare
  wallet netbridge.simulation_wallet;
  order_row netbridge.simulation_orders;
  evaluated_at timestamptz;
begin
  select * into strict wallet from netbridge.simulation_wallet where singleton for update;
  if not wallet.enabled then return null; end if;
  select * into order_row from netbridge.simulation_orders
    where state in ('reserved', 'pending') and ready_at <= clock_timestamp()
    order by ready_at, id limit 1 for update;
  if not found then return null; end if;
  evaluated_at := clock_timestamp();
  if exists (select from netbridge.call_activations where order_id = order_row.id) and (
    not wallet.api_enabled or wallet.communication_paused or not exists (
      select from netbridge.call_activations a
      join netbridge.simulated_data_quotes q on q.id = a.simulation_quote_id
      join netbridge.simulated_data_observations d on d.user_id = a.recipient_id and d.carrier = q.carrier
      join netbridge.eligibility e on e.user_id = a.recipient_id and e.enabled
      join netbridge.simulation_recipients r on r.user_id = a.recipient_id
      join netbridge.verified_numbers n on n.id = r.verified_number_id and n.user_id = a.recipient_id
      where a.order_id = order_row.id and a.expires_at > evaluated_at and a.cancelled_at is null
        and a.expired_at is null and a.accepted_at is null and q.coverage = 'unrestricted'
        and q.expires_at > evaluated_at and q.product_id = order_row.product_id
        and q.amount_kobo = order_row.amount_kobo and n.verified_at is not null
        and r.revoked_at is null and r.consent_until > evaluated_at
        and d.connectivity = 'data_unavailable' and d.balance_mb = 0
        and d.observed_at <= evaluated_at and d.observed_at > evaluated_at - interval '60 seconds'
        and netbridge.simulated_call_needs_data(a.recipient_id, evaluated_at)
      for share of q, d, e, r, n
    )
  ) then
    return netbridge.settle_simulation(order_row.id, 'failed');
  end if;
  if order_row.scenario = 'failure' then return netbridge.settle_simulation(order_row.id, 'failed'); end if;
  if order_row.scenario = 'uncertain' then
    update netbridge.simulation_orders set state = 'unknown' where id = order_row.id returning * into order_row;
    return order_row;
  end if;
  if order_row.scenario = 'delay' and order_row.state = 'reserved' then
    update netbridge.simulation_orders set state = 'pending', ready_at = clock_timestamp() + interval '15 seconds'
      where id = order_row.id returning * into order_row;
    return order_row;
  end if;
  return netbridge.settle_simulation(order_row.id, 'delivered');
end;
$$;

revoke all on function netbridge.simulated_call_needs_data(uuid,timestamptz),
  netbridge.allocate_simulated_call_data(uuid) from public, anon, authenticated, service_role, netbridge_simulation_worker;
