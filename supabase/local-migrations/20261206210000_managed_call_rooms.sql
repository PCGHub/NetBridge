-- Review candidate. Kept out of hosted migration staging.
begin;
create role netbridge_call_cleanup nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role netbridge_call_pause_owner nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema netbridge to netbridge_call_cleanup, netbridge_call_pause_owner;

-- Pause and terminal state commit together. The trigger's owner cannot edit the
-- wallet, inspect participant records, or change any other call column.
grant select (cancelled_at, expired_at, expires_at), update (cancelled_at)
  on netbridge.call_activations to netbridge_call_pause_owner;
create policy call_pause_read on netbridge.call_activations
  for select to netbridge_call_pause_owner using (true);
create policy call_pause_write on netbridge.call_activations
  for update to netbridge_call_pause_owner using (cancelled_at is null)
  with check (cancelled_at is not null);

create function netbridge.terminate_calls_on_pause()
returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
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
grant netbridge_call_pause_owner to current_user with inherit false, set true;
grant create on schema netbridge to netbridge_call_pause_owner;
alter function netbridge.terminate_calls_on_pause() owner to netbridge_call_pause_owner;
revoke create on schema netbridge from netbridge_call_pause_owner;
revoke netbridge_call_pause_owner from current_user granted by current_user;
commit;
