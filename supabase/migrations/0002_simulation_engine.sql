-- The simulation ledger is isolated from the future live allocation tables.
-- Owner-only functions intentionally have no HTTP exposure or client grants.
create table netbridge.simulation_wallet (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  budget_kobo bigint not null default 0 check (budget_kobo >= 0),
  daily_cap_kobo bigint not null default 0 check (daily_cap_kobo >= 0),
  monthly_cap_kobo bigint not null default 0 check (monthly_cap_kobo >= 0),
  cooldown_seconds integer not null default 60 check (cooldown_seconds >= 0)
);
insert into netbridge.simulation_wallet default values;

create table netbridge.simulation_recipients (
  user_id uuid primary key references auth.users(id),
  verified_number_id uuid not null references netbridge.verified_numbers(id),
  consent_until timestamptz not null,
  revoked_at timestamptz
);

create table netbridge.simulation_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  request_key text not null check (request_key ~ '^[A-Za-z0-9_-]{16,128}$'),
  product_id text not null check (product_id in ('sim-mtn-100', 'sim-glo-100')),
  amount_kobo bigint not null check (amount_kobo > 0),
  scenario text not null check (scenario in ('success', 'failure', 'delay', 'uncertain')),
  state text not null default 'reserved' check (state in ('reserved', 'pending', 'unknown', 'delivered', 'failed')),
  created_at timestamptz not null default clock_timestamp(),
  ready_at timestamptz not null default clock_timestamp(),
  settled_at timestamptz,
  unique (user_id, request_key),
  check ((settled_at is not null) = (state in ('delivered', 'failed')))
);
create index simulation_orders_queue on netbridge.simulation_orders (ready_at, id)
  where state in ('reserved', 'pending');
create index simulation_orders_user_recent on netbridge.simulation_orders (user_id, created_at desc);
create index simulation_orders_settlement on netbridge.simulation_orders (settled_at)
  where state = 'delivered';

create table netbridge.simulation_ledger (
  order_id uuid not null references netbridge.simulation_orders(id),
  event text not null check (event in ('reserve', 'capture', 'release')),
  amount_kobo bigint not null check (amount_kobo > 0),
  created_at timestamptz not null default clock_timestamp(),
  primary key (order_id, event)
);
create unique index simulation_ledger_single_settlement
  on netbridge.simulation_ledger (order_id) where event in ('capture', 'release');

create function netbridge.reserve_simulation(actor uuid, request_key text, product text, scenario text)
returns netbridge.simulation_orders
language plpgsql volatile set search_path = pg_catalog, netbridge
as $$
declare
  wallet netbridge.simulation_wallet;
  caps netbridge.eligibility;
  order_row netbridge.simulation_orders;
  charge bigint := 10000;
  current_time_utc timestamptz;
  day_start timestamptz;
  month_start timestamptz;
  total_used numeric;
  day_used numeric;
  month_used numeric;
  user_day_used numeric;
  user_month_used numeric;
begin
  if actor is null or request_key is null or request_key !~ '^[A-Za-z0-9_-]{16,128}$'
    or product is null or product not in ('sim-mtn-100', 'sim-glo-100')
    or scenario is null or scenario not in ('success', 'failure', 'delay', 'uncertain') then
    raise exception 'INVALID_SIMULATION_REQUEST';
  end if;

  select * into strict wallet from netbridge.simulation_wallet where singleton for update;
  select * into order_row from netbridge.simulation_orders o
    where o.user_id = actor and o.request_key = reserve_simulation.request_key;
  if found then
    if order_row.product_id <> product or order_row.scenario <> scenario then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return order_row;
  end if;

  current_time_utc := clock_timestamp();
  day_start := date_trunc('day', current_time_utc, 'UTC');
  month_start := date_trunc('month', current_time_utc, 'UTC');

  select * into caps from netbridge.eligibility where user_id = actor and enabled for share;
  if not wallet.enabled or not found or not exists (
    select from netbridge.simulation_recipients r
      join netbridge.verified_numbers n on n.id = r.verified_number_id
      where r.user_id = actor and n.user_id = actor and n.verified_at is not null
        and r.revoked_at is null and r.consent_until > current_time_utc
      for share of r, n
  ) then
    raise exception 'SIMULATION_DENIED';
  end if;

  if exists (select from netbridge.simulation_orders where user_id = actor
    and (state in ('reserved', 'pending', 'unknown')
      or created_at > current_time_utc - make_interval(secs => wallet.cooldown_seconds))) then
    raise exception 'SIMULATION_COOLDOWN';
  end if;

  -- Outstanding reservations count against every active period until settled.
  select
    coalesce(sum(amount_kobo), 0),
    coalesce(sum(amount_kobo) filter (where settled_at is null or settled_at >= day_start), 0),
    coalesce(sum(amount_kobo) filter (where settled_at is null or settled_at >= month_start), 0),
    coalesce(sum(amount_kobo) filter (where user_id = actor and (settled_at is null or settled_at >= day_start)), 0),
    coalesce(sum(amount_kobo) filter (where user_id = actor and (settled_at is null or settled_at >= month_start)), 0)
    into total_used, day_used, month_used, user_day_used, user_month_used
    from netbridge.simulation_orders where state <> 'failed';

  if total_used + charge > wallet.budget_kobo or day_used + charge > wallet.daily_cap_kobo
    or month_used + charge > wallet.monthly_cap_kobo or user_day_used + charge > caps.daily_limit_kobo
    or user_month_used + charge > caps.monthly_limit_kobo then
    raise exception 'SIMULATION_LIMIT';
  end if;

  insert into netbridge.simulation_orders (user_id, request_key, product_id, amount_kobo, scenario)
    values (actor, reserve_simulation.request_key, product, charge, reserve_simulation.scenario)
    returning * into order_row;
  insert into netbridge.simulation_ledger (order_id, event, amount_kobo)
    values (order_row.id, 'reserve', charge);
  return order_row;
end;
$$;

create function netbridge.settle_simulation(order_id uuid, outcome text)
returns netbridge.simulation_orders
language plpgsql volatile set search_path = pg_catalog, netbridge
as $$
declare order_row netbridge.simulation_orders;
begin
  if outcome is null or outcome not in ('delivered', 'failed') then
    raise exception 'INVALID_SIMULATION_OUTCOME';
  end if;
  perform 1 from netbridge.simulation_wallet where singleton for update;
  select * into strict order_row from netbridge.simulation_orders where id = order_id for update;
  if order_row.state = outcome then return order_row; end if;
  if order_row.state in ('delivered', 'failed') then raise exception 'SIMULATION_ALREADY_SETTLED'; end if;
  update netbridge.simulation_orders set state = outcome, settled_at = clock_timestamp()
    where id = order_id returning * into order_row;
  insert into netbridge.simulation_ledger (order_id, event, amount_kobo)
    values (order_row.id, case outcome when 'delivered' then 'capture' else 'release' end, order_row.amount_kobo);
  return order_row;
end;
$$;

create function netbridge.process_simulation()
returns netbridge.simulation_orders
language plpgsql volatile set search_path = pg_catalog, netbridge
as $$
declare
  wallet netbridge.simulation_wallet;
  order_row netbridge.simulation_orders;
begin
  select * into strict wallet from netbridge.simulation_wallet where singleton for update;
  if not wallet.enabled then return null; end if;
  select * into order_row from netbridge.simulation_orders
    where state in ('reserved', 'pending') and ready_at <= clock_timestamp()
    order by ready_at, id limit 1 for update;
  if not found then return null; end if;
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

alter table netbridge.simulation_wallet enable row level security;
alter table netbridge.simulation_recipients enable row level security;
alter table netbridge.simulation_orders enable row level security;
alter table netbridge.simulation_ledger enable row level security;
revoke all on netbridge.simulation_wallet, netbridge.simulation_recipients,
  netbridge.simulation_orders, netbridge.simulation_ledger from public, anon, authenticated;
revoke all on function netbridge.reserve_simulation(uuid, text, text, text),
  netbridge.settle_simulation(uuid, text), netbridge.process_simulation() from public, anon, authenticated;
