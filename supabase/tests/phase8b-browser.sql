-- Seed only the isolated browser database. The real provider remains disabled.
insert into auth.users (id,email) values
  ('00000000-0000-4000-a000-000000000001','test@example.test'),
  ('00000000-0000-4000-a000-000000000002','recipient@example.test');
insert into netbridge.verified_numbers(user_id,msisdn,verified_at)
  values ('00000000-0000-4000-a000-000000000002','+2348012345678',clock_timestamp());
insert into netbridge.simulation_recipients(user_id,verified_number_id,consent_until)
  select user_id,id,clock_timestamp()+interval '10 minutes' from netbridge.verified_numbers;
insert into netbridge.eligibility(user_id,enabled,daily_limit_kobo,monthly_limit_kobo)
  select user_id,true,10000,10000 from netbridge.simulation_recipients;
update netbridge.simulation_wallet set enabled=true,api_enabled=true,budget_kobo=10000,
  daily_cap_kobo=10000,monthly_cap_kobo=10000,cooldown_seconds=0 where singleton;
create role call_cleanup_fixture login nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant netbridge_call_cleanup to call_cleanup_fixture with inherit true, set false;
update auth.users set raw_app_meta_data = '{"role":"admin"}'
  where id='00000000-0000-4000-a000-000000000002';
