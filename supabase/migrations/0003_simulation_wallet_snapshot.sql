-- Publish a new row version on each ledger change. A transaction with an older
-- repeatable-read snapshot must fail serialization instead of accounting
-- against stale orders after it waits on the wallet lock.
create function netbridge.touch_simulation_wallet()
returns trigger language plpgsql volatile set search_path = pg_catalog, netbridge
as $$
begin
  update netbridge.simulation_wallet set budget_kobo = budget_kobo where singleton;
  return new;
end;
$$;

create trigger touch_simulation_wallet
before insert on netbridge.simulation_ledger
for each row execute function netbridge.touch_simulation_wallet();

revoke all on function netbridge.touch_simulation_wallet() from public, anon, authenticated;
