-- Expose a narrow self-service read without granting browser access to NetBridge tables.
create function public.netbridge_simulation_account_summary()
returns jsonb
language sql stable security definer set search_path = pg_catalog
as $$
  with actor as (select auth.uid() as id),
  verified as (
    select r.user_id
    from actor
    join netbridge.simulation_recipients r on r.user_id = actor.id
    join netbridge.verified_numbers n on n.id = r.verified_number_id and n.user_id = actor.id
    where r.revoked_at is null and r.consent_until > statement_timestamp()
      and n.verified_at is not null
  ),
  history as (
    select o.id, o.product_id, o.state, o.amount_kobo, o.created_at
    from actor
    join netbridge.simulation_orders o on o.user_id = actor.id
    order by o.created_at desc, o.id desc
    limit 20
  )
  select jsonb_build_object(
    'simulation', true,
    'recipientVerified', exists(select from verified),
    'eligible', exists(select from verified v join netbridge.eligibility e on e.user_id = v.user_id where e.enabled)
      and exists(select from netbridge.simulation_wallet where singleton and enabled),
    'allocations', coalesce(
      (select jsonb_agg(to_jsonb(history) order by history.created_at desc, history.id desc) from history),
      '[]'::jsonb
    )
  )
  from actor
  where actor.id is not null;
$$;

revoke all on function public.netbridge_simulation_account_summary() from public, anon, authenticated;
grant execute on function public.netbridge_simulation_account_summary() to authenticated;
