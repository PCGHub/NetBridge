-- Share the existing atomic wallet, consent, cooldown and period-limit checks.
alter table netbridge.simulation_orders
  drop constraint simulation_orders_scenario_check,
  drop constraint simulation_orders_product_id_check,
  add constraint simulation_orders_provider_shape check (
    (scenario in ('success','failure','delay','uncertain') and product_id in ('sim-mtn-100','sim-glo-100'))
    or (scenario = 'vtpass-sandbox' and product_id ~ '^vtpass-[a-z0-9-]+:[A-Za-z0-9_-]{1,72}$')
  );

alter table netbridge.simulation_wallet
  add column vtpass_enabled boolean not null default false,
  add column vtpass_cap_kobo bigint not null default 0 check (vtpass_cap_kobo between 0 and 100000);

create function netbridge.reserve_simulation_priced(actor uuid, request_key text, product text, scenario text, charge bigint)
returns netbridge.simulation_orders
language plpgsql volatile set search_path = pg_catalog, netbridge
as $$
declare
  wallet netbridge.simulation_wallet;
  caps netbridge.eligibility;
  order_row netbridge.simulation_orders;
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
    or charge is null or charge <= 0 or product is null or scenario is null
    or not (
      (scenario in ('success', 'failure', 'delay', 'uncertain') and product in ('sim-mtn-100', 'sim-glo-100') and charge = 10000)
      or (scenario = 'vtpass-sandbox' and product ~ '^vtpass-[a-z0-9-]+:[A-Za-z0-9_-]{1,72}$' and charge <= 100000)
    ) then
    raise exception 'INVALID_SIMULATION_REQUEST';
  end if;

  select * into strict wallet from netbridge.simulation_wallet where singleton for update;
  select * into order_row from netbridge.simulation_orders o
    where o.user_id = actor and o.request_key = reserve_simulation_priced.request_key;
  if found then
    if order_row.product_id <> product or order_row.scenario <> scenario or order_row.amount_kobo <> charge then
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
    values (actor, reserve_simulation_priced.request_key, product, charge, reserve_simulation_priced.scenario)
    returning * into order_row;
  insert into netbridge.simulation_ledger (order_id, event, amount_kobo)
    values (order_row.id, 'reserve', charge);
  return order_row;
end;
$$;

revoke all on function netbridge.reserve_simulation_priced(uuid,text,text,text,bigint) from public, anon, authenticated;

create or replace function netbridge.reserve_simulation(actor uuid, request_key text, product text, scenario text)
returns netbridge.simulation_orders
language sql volatile set search_path = pg_catalog as $$
  select netbridge.reserve_simulation_priced(actor, request_key, product, scenario, 10000);
$$;

create table netbridge.vtpass_sandbox_attempts (
  order_id uuid primary key references netbridge.simulation_orders(id),
  provider_ref text not null unique check (provider_ref ~ '^[0-9]{12}[a-f0-9]{32}$'),
  outcome text not null default 'unknown' check (outcome in ('unknown','pending','delivered','failed')),
  requery_after timestamptz not null default clock_timestamp() + interval '30 seconds',
  requeries smallint not null default 0 check (requeries between 0 and 8)
);
alter table netbridge.vtpass_sandbox_attempts enable row level security;
revoke all on netbridge.vtpass_sandbox_attempts from public, anon, authenticated;

-- The server supplies verified AAL2 identity and a fresh fixed-price quote.
-- API users cannot execute this RPC with a publishable key or user JWT.
create function public.netbridge_vtpass_acceptance(
  action text, actor uuid, target uuid default null, request_id uuid default null,
  bundle text default null, price_kobo bigint default null, external_ref text default null,
  observed text default null, attempt_number integer default null
)
returns jsonb
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare
  wallet netbridge.simulation_wallet;
  order_row netbridge.simulation_orders;
  attempt netbridge.vtpass_sandbox_attempts;
begin
  if actor is null or not exists (
    select from auth.users u where u.id = actor and u.email_confirmed_at is not null
      and u.raw_app_meta_data->>'role' = 'admin'
  ) then return jsonb_build_object('code','DENIED'); end if;

  if action = 'list' then
    return jsonb_build_object('code','OK','orders',coalesce((
      select jsonb_agg(to_jsonb(history) order by history.created_at desc)
      from (select o.id,o.product_id,o.amount_kobo,o.created_at,v.outcome,v.requeries
        from netbridge.simulation_orders o join netbridge.vtpass_sandbox_attempts v on v.order_id = o.id
        where o.user_id = actor order by o.created_at desc limit 20) history
    ),'[]'::jsonb));
  end if;

  select * into strict wallet from netbridge.simulation_wallet where singleton for update;
  if action = 'claim_purchase' then
    if request_id is null or bundle is null
      or bundle !~ '^vtpass-(mtn-data|glo-data|airtel-data|etisalat-data|9mobile-data):[A-Za-z0-9_-]{1,72}$'
      or price_kobo is null or price_kobo not between 1 and 100000
      or external_ref is null or external_ref !~ '^[0-9]{12}[a-f0-9]{32}$'
      then return jsonb_build_object('code','INVALID'); end if;

    select * into order_row from netbridge.simulation_orders o
      where o.user_id = actor and o.request_key = 'vtpass-' || request_id::text;
    if found then
      if order_row.product_id <> bundle then return jsonb_build_object('code','CONFLICT'); end if;
      return jsonb_build_object('code','EXISTING','id',order_row.id);
    end if;

    if not wallet.enabled or not wallet.api_enabled or not wallet.vtpass_enabled
      then return jsonb_build_object('code','DISABLED'); end if;
    if price_kobo + (select coalesce(sum(amount_kobo),0) from netbridge.simulation_orders
        where scenario = 'vtpass-sandbox' and state <> 'failed') > wallet.vtpass_cap_kobo
      then return jsonb_build_object('code','LIMIT'); end if;

    order_row := netbridge.reserve_simulation_priced(actor, 'vtpass-' || request_id::text,
      bundle, 'vtpass-sandbox', price_kobo);
    -- Commit the ambiguous state before the only permitted pay call. The
    -- simulation worker never sees a dispatchable provider order.
    update netbridge.simulation_orders set state = 'unknown' where id = order_row.id;
    insert into netbridge.vtpass_sandbox_attempts(order_id, provider_ref) values (order_row.id, external_ref);
    insert into netbridge.audit_logs(actor_id,action,target_id) values (actor,'vtpass:purchase_claimed',order_row.id::text);
    return jsonb_build_object('code','CLAIMED','id',order_row.id);
  end if;

  select * into order_row from netbridge.simulation_orders o where o.id = target and o.user_id = actor;
  if not found then return jsonb_build_object('code','DENIED'); end if;
  select * into attempt from netbridge.vtpass_sandbox_attempts v where v.order_id = target for update;
  if not found then return jsonb_build_object('code','DENIED'); end if;
  if attempt.outcome in ('delivered','failed') then
    return jsonb_build_object('code','SETTLED','outcome',attempt.outcome);
  end if;

  if action = 'claim_requery' then
    if attempt.requeries >= 8 or attempt.requery_after > clock_timestamp()
      then return jsonb_build_object('code','REQUERY_WAIT'); end if;
    update netbridge.vtpass_sandbox_attempts set requeries = requeries + 1,
      requery_after = clock_timestamp() + make_interval(secs => least(900, 30 * (2 ^ requeries)::int))
      where order_id = target returning * into attempt;
    return jsonb_build_object('code','CLAIMED','reference',attempt.provider_ref,
      'priceKobo',order_row.amount_kobo,'attemptNumber',attempt.requeries);
  end if;

  if action is distinct from 'record' or observed is null or observed not in ('unknown','pending','delivered','failed')
    or attempt_number is distinct from attempt.requeries or (observed in ('failed','delivered') and attempt_number = 0)
    then return jsonb_build_object('code','INVALID'); end if;

  if observed in ('delivered','failed') then perform netbridge.settle_simulation(target, observed); end if;
  update netbridge.vtpass_sandbox_attempts set outcome = observed where order_id = target;
  insert into netbridge.audit_logs(actor_id,action,target_id)
    values (actor,'vtpass:' || observed,target::text);
  return jsonb_build_object('code','RECORDED','outcome',observed);
end
$$;

revoke all on function public.netbridge_vtpass_acceptance(text,uuid,uuid,uuid,text,bigint,text,text,integer)
  from public, anon, authenticated;
grant execute on function public.netbridge_vtpass_acceptance(text,uuid,uuid,uuid,text,bigint,text,text,integer)
  to service_role;
