-- Read-only: compare the reported hosted baseline with the current migration history.
with expected(version, name) as (values
  ('20261205161837', '0001_netbridge_foundation'),
  ('20261205161839', '0002_simulation_engine'),
  ('20261205161840', '0003_simulation_wallet_snapshot'),
  ('20261205161841', '0004_simulation_account_summary'),
  ('20261205161843', '0005_simulation_worker_role'),
  ('20261205161844', '0006_authenticated_simulation_reservations'),
  ('20261205163203', '20261205162000_netbridge_advisor_hardening'),
  ('20261205163205', '20261205162100_account_recipient_controls'),
  ('20261205231004', '20261205215000_vtpass_sandbox_acceptance')
)
select e.version, e.name, h.name as actual_name,
  coalesce(h.name = e.name, false) as exact_match,
  coalesce(cardinality(h.statements), 0) as recorded_statement_count
from expected e
left join supabase_migrations.schema_migrations h using (version)
order by e.version;

select version, name
from supabase_migrations.schema_migrations
order by version;

-- Export these exact two version/name rows as a headerless TSV for staging.
select version, name from supabase_migrations.schema_migrations
where name in ('20261205170000_call_activation', '20261205170100_communication_operations')
order by version;
