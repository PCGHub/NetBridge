alter table netbridge.simulation_wallet add column api_enabled boolean not null default false;

create table netbridge.simulation_request_rate (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  attempts smallint not null check (attempts between 1 and 9)
);
alter table netbridge.simulation_request_rate enable row level security;
revoke all on netbridge.simulation_request_rate from public, anon, authenticated;

create function public.netbridge_request_simulation(idempotency_key text, product_id text)
returns jsonb
language plpgsql volatile security definer set search_path = pg_catalog
as $$
declare
  actor uuid := auth.uid();
  request_time timestamptz := clock_timestamp();
  current_window timestamptz := date_trunc('minute', request_time, 'UTC');
  request_count smallint;
  order_row netbridge.simulation_orders;
  outcome text;
  retry_after integer;
begin
  if actor is null or not exists (
    select from auth.users where id = actor and email_confirmed_at is not null
  ) then
    return jsonb_build_object('code', 'UNAUTHORIZED');
  end if;

  if not exists (select from netbridge.simulation_wallet where singleton and api_enabled and enabled) then
    return jsonb_build_object('code', 'SPONSORSHIP_DISABLED');
  end if;

  -- Lock the actor's bucket. Refused attempts commit with the counter and audit record.
  insert into netbridge.simulation_request_rate as bucket (user_id, window_start, attempts)
    values (actor, current_window, 1)
    on conflict (user_id) do update
      set window_start = greatest(bucket.window_start, excluded.window_start),
          attempts = case when bucket.window_start < excluded.window_start then 1
                          else least(bucket.attempts + 1, 9) end
      where bucket.window_start < excluded.window_start or bucket.attempts < 9
    returning attempts into request_count;

  if request_count is null or request_count > 8 then
    if request_count = 9 then
      insert into netbridge.audit_logs (actor_id, action) values (actor, 'simulation_request:RATE_LIMIT');
    end if;
    retry_after := greatest(1, ceil(extract(epoch from current_window + interval '1 minute' - clock_timestamp()))::integer);
    return jsonb_build_object('code', 'RATE_LIMIT', 'retryAfter', retry_after);
  end if;

  if idempotency_key is null or idempotency_key !~ '^[A-Za-z0-9_-]{16,128}$'
    or product_id is null or product_id not in ('sim-mtn-100', 'sim-glo-100') then
    outcome := 'INVALID_REQUEST';
  else
    -- Recheck under the same wallet lock used by the engine and by shutdown.
    perform 1 from netbridge.simulation_wallet where singleton and api_enabled and enabled for update;
    if not found then
      outcome := 'SPONSORSHIP_DISABLED';
    else
      begin
        order_row := netbridge.reserve_simulation(actor, idempotency_key, product_id, 'success');
        outcome := 'ACCEPTED';
      exception when raise_exception then
        if sqlerrm not in ('SIMULATION_DENIED', 'SIMULATION_LIMIT', 'SIMULATION_COOLDOWN', 'IDEMPOTENCY_CONFLICT') then
          raise;
        end if;
        outcome := sqlerrm;
      end;
    end if;
  end if;

  insert into netbridge.audit_logs (actor_id, action, target_id)
    values (actor, 'simulation_request:' || outcome, order_row.id::text);

  if outcome <> 'ACCEPTED' then
    return jsonb_build_object('code', outcome);
  end if;
  return jsonb_build_object('code', outcome, 'id', order_row.id,
    'productId', order_row.product_id, 'state', order_row.state, 'amountKobo', order_row.amount_kobo);
end;
$$;

revoke all on function public.netbridge_request_simulation(text, text) from public, anon, authenticated;
grant execute on function public.netbridge_request_simulation(text, text) to authenticated;
