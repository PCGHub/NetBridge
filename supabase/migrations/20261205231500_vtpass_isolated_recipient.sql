-- One deliberately non-resettable acceptance window. Only an operator may
-- record the reviewed catalogue variation. No phone ownership row is written.
alter table netbridge.simulation_wallet add constraint vtpass_isolated_window_cap check (vtpass_cap_kobo <= 5000);

create table netbridge.vtpass_acceptance_window (
  singleton boolean primary key default true check (singleton),
  recipient text not null default '08011111111' check (recipient = '08011111111'),
  reviewed_variation text check (reviewed_variation ~ '^[A-Za-z0-9_-]{1,72}$'),
  actor_id uuid references auth.users(id),
  consented_until timestamptz,
  revoked_at timestamptz,
  order_id uuid unique references netbridge.simulation_orders(id),
  check ((actor_id is null) = (consented_until is null))
);
create index vtpass_acceptance_window_actor on netbridge.vtpass_acceptance_window(actor_id);
insert into netbridge.vtpass_acceptance_window default values;
alter table netbridge.vtpass_acceptance_window enable row level security;
revoke all on netbridge.vtpass_acceptance_window from public, anon, authenticated, service_role;

create function public.netbridge_vtpass_consent(action text, acknowledgement boolean default false)
returns jsonb
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare
  caller uuid := auth.uid();
  window_row netbridge.vtpass_acceptance_window;
begin
  if auth.jwt()->>'aal' is distinct from 'aal2' or not exists (
    select from auth.users u where u.id = caller and u.email_confirmed_at is not null
      and lower(u.email) = 'victor@pcgh.online' and u.raw_app_meta_data->>'role' = 'admin'
  ) then return jsonb_build_object('code','DENIED'); end if;

  if action in ('enroll','revoke') then
    perform 1 from netbridge.simulation_wallet where singleton for update;
    if action = 'enroll' then
      if acknowledgement is not true then return jsonb_build_object('code','CONSENT_REQUIRED'); end if;
      update netbridge.vtpass_acceptance_window set actor_id = caller,
        consented_until = clock_timestamp() + interval '24 hours', revoked_at = null
        where singleton and order_id is null;
      if not found then return jsonb_build_object('code','CONSUMED'); end if;
    else
      update netbridge.vtpass_acceptance_window set revoked_at = clock_timestamp()
        where singleton and actor_id = caller and revoked_at is null;
      if not found then return jsonb_build_object('code','OK'); end if;
    end if;
    insert into netbridge.audit_logs(actor_id,action) values (caller,'vtpass_consent:' || netbridge_vtpass_consent.action);
  elsif action is distinct from 'review' then return jsonb_build_object('code','INVALID');
  end if;

  select * into strict window_row from netbridge.vtpass_acceptance_window where singleton;
  return jsonb_build_object('code','OK','recipient',window_row.recipient,'reviewedVariation',window_row.reviewed_variation,
    'active',coalesce(window_row.actor_id = caller and window_row.revoked_at is null
      and window_row.consented_until > clock_timestamp(),false),
    'consentedUntil',window_row.consented_until,'revokedAt',window_row.revoked_at,
    'consumed',window_row.order_id is not null);
end
$$;

revoke all on function public.netbridge_vtpass_consent(text,boolean) from public, anon, authenticated;
grant execute on function public.netbridge_vtpass_consent(text,boolean) to authenticated;

create or replace function netbridge.reserve_simulation_priced(actor uuid, request_key text, product text, scenario text, charge bigint)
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
  if not wallet.enabled or not found then raise exception 'SIMULATION_DENIED'; end if;
  if scenario = 'vtpass-sandbox' then
    if not exists (select from netbridge.vtpass_acceptance_window w
      where w.singleton and w.actor_id = actor and w.consented_until > current_time_utc
      and w.revoked_at is null and w.order_id is null and charge = 4999
      and product = 'vtpass-airtel-data:' || w.reviewed_variation)
      then raise exception 'SIMULATION_DENIED'; end if;
  elsif not exists (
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

-- Preserve the established history and settlement implementation without
-- leaving its original purchase entry point available to the service role.
alter function public.netbridge_vtpass_acceptance(text,uuid,uuid,uuid,text,bigint,text,text,integer)
  set schema netbridge;
revoke all on function netbridge.netbridge_vtpass_acceptance(text,uuid,uuid,uuid,text,bigint,text,text,integer)
  from public, anon, authenticated, service_role;

create function public.netbridge_vtpass_acceptance(
  action text, actor uuid, target uuid default null, request_id uuid default null,
  bundle text default null, price_kobo bigint default null, external_ref text default null,
  observed text default null, attempt_number integer default null
)
returns jsonb
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare
  wallet netbridge.simulation_wallet;
  window_row netbridge.vtpass_acceptance_window;
  result jsonb;
begin
  if action = 'claim_purchase' then
    if not exists (select from auth.users u where u.id = actor and u.email_confirmed_at is not null
      and lower(u.email) = 'victor@pcgh.online' and u.raw_app_meta_data->>'role' = 'admin')
      then return jsonb_build_object('code','DENIED'); end if;
    select * into strict wallet from netbridge.simulation_wallet where singleton for update;
    select * into strict window_row from netbridge.vtpass_acceptance_window where singleton for update;
    if window_row.order_id is not null then
      if exists (select from netbridge.simulation_orders o where o.id = window_row.order_id
        and o.user_id = actor and o.request_key = 'vtpass-' || request_id::text and o.product_id = bundle)
        then return jsonb_build_object('code','EXISTING','id',window_row.order_id); end if;
      return jsonb_build_object('code','CONSUMED');
    end if;
    if not wallet.enabled or not wallet.api_enabled or not wallet.vtpass_enabled
      then return jsonb_build_object('code','DISABLED'); end if;
    if window_row.actor_id is distinct from actor or window_row.revoked_at is not null
      or not coalesce(window_row.consented_until > clock_timestamp(),false)
      then return jsonb_build_object('code','CONSENT_REQUIRED'); end if;
    if price_kobo is distinct from 4999 or window_row.reviewed_variation is null
      or bundle is distinct from ('vtpass-airtel-data:' || window_row.reviewed_variation)
      then return jsonb_build_object('code','QUOTE_CHANGED'); end if;
    if wallet.vtpass_cap_kobo not between 4999 and 5000
      then return jsonb_build_object('code','LIMIT'); end if;
  end if;

  result := netbridge.netbridge_vtpass_acceptance(action, actor, target, request_id, bundle,
    price_kobo, external_ref, observed, attempt_number);
  if action = 'claim_purchase' and result->>'code' = 'CLAIMED' then
    update netbridge.vtpass_acceptance_window set order_id = (result->>'id')::uuid where singleton;
  end if;
  return result;
end
$$;

revoke all on function public.netbridge_vtpass_acceptance(text,uuid,uuid,uuid,text,bigint,text,text,integer)
  from public, anon, authenticated;
grant execute on function public.netbridge_vtpass_acceptance(text,uuid,uuid,uuid,text,bigint,text,text,integer)
  to service_role;
