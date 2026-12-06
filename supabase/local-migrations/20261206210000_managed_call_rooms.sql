-- Review candidate. Kept out of hosted migration staging.
create role netbridge_call_cleanup nologin;

create function netbridge.terminal_call_rooms(candidates uuid[])
returns setof uuid
language sql stable security definer set search_path = pg_catalog as $$
  select id from netbridge.call_activations
    where cardinality(candidates) <= 20 and id = any(candidates)
      and (cancelled_at is not null or expired_at is not null or expires_at <= statement_timestamp()
        or (select communication_paused from netbridge.simulation_wallet where singleton))
$$;
revoke all on function netbridge.terminal_call_rooms(uuid[]) from public, anon, authenticated, service_role;
grant usage on schema netbridge to netbridge_call_cleanup;
grant execute on function netbridge.terminal_call_rooms(uuid[]) to netbridge_call_cleanup;

-- Preserve terminal state if communications are later resumed.
create function netbridge.terminate_calls_on_pause()
returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  update netbridge.call_activations set cancelled_at = clock_timestamp()
    where cancelled_at is null and expired_at is null and expires_at > statement_timestamp();
  return new;
end
$$;
revoke all on function netbridge.terminate_calls_on_pause() from public, anon, authenticated, service_role;
create trigger terminate_calls_on_pause after update of communication_paused on netbridge.simulation_wallet
  for each row when (new.communication_paused and not old.communication_paused)
  execute function netbridge.terminate_calls_on_pause();
