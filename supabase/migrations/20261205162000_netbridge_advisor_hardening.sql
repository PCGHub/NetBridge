-- Managed Supabase installs may provide this event-trigger helper in public.
-- Its owner and event trigger stay in place; API roles need no direct EXECUTE.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;

-- Foreign keys without a covering leading-column index in the baseline schema.
create index verified_numbers_user_id_idx on netbridge.verified_numbers (user_id);
create index devices_user_id_idx on netbridge.devices (user_id);
create index connectivity_observations_user_id_idx on netbridge.connectivity_observations (user_id);
create index connectivity_observations_device_id_idx on netbridge.connectivity_observations (device_id);
create index products_provider_id_idx on netbridge.products (provider_id);
create index allocations_verified_number_id_idx on netbridge.allocations (verified_number_id);
create index allocations_product_id_idx on netbridge.allocations (product_id);
create index reservations_budget_id_idx on netbridge.reservations (budget_id);
create index ledger_entries_budget_id_idx on netbridge.ledger_entries (budget_id);
create index communication_sessions_user_id_idx on netbridge.communication_sessions (user_id);
create index network_diagnostics_session_id_idx on netbridge.network_diagnostics (session_id);
create index network_diagnostics_user_id_idx on netbridge.network_diagnostics (user_id);
create index simulation_recipients_verified_number_id_idx on netbridge.simulation_recipients (verified_number_id);
