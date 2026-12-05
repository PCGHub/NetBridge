-- The worker receives no table grants and cannot reserve funds or resolve unknown orders.
create role netbridge_simulation_worker nologin;
grant usage on schema netbridge to netbridge_simulation_worker;

-- Existing fixed search_path and PUBLIC revocation remain in force.
alter function netbridge.process_simulation() security definer;
grant execute on function netbridge.process_simulation() to netbridge_simulation_worker;
