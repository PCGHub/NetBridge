-- Account-facing controls use the verified Supabase identity. Device entries are
-- user-managed labels, not hardware attestations or session credentials.
create function public.netbridge_recipient_controls()
returns jsonb
language sql stable security definer set search_path = pg_catalog
as $$
  select jsonb_build_object(
    'verifiedNumbers', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'lastFour', right(n.msisdn, 4)) order by n.created_at, n.id)
      from netbridge.verified_numbers n where n.user_id = u.id and n.verified_at is not null
    ), '[]'::jsonb),
    'consent', (
      select jsonb_build_object('numberId', r.verified_number_id, 'expiresAt', r.consent_until)
      from netbridge.simulation_recipients r
      join netbridge.verified_numbers n on n.id = r.verified_number_id and n.user_id = u.id
      where r.user_id = u.id and r.revoked_at is null and r.consent_until > statement_timestamp()
        and n.verified_at is not null
    ),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'alias', d.device_alias) order by d.created_at, d.id)
      from netbridge.devices d where d.user_id = u.id and d.revoked_at is null
    ), '[]'::jsonb)
  )
  from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create function public.netbridge_update_recipient_controls(operation text, item_id uuid default null, label text default null)
returns text
language plpgsql volatile security definer set search_path = pg_catalog
as $$
declare
  actor uuid := auth.uid();
  account auth.users;
  target uuid;
  verified_msisdn text;
  clean_label text := btrim(label);
begin
  -- Serialize consent and active device changes for the same account.
  select * into account from auth.users where id = actor and email_confirmed_at is not null for no key update;
  if not found then return 'UNAUTHORIZED'; end if;

  case operation
    when 'sync_phone' then
      verified_msisdn := '+' || ltrim(account.phone, '+');
      if account.phone_confirmed_at is null or verified_msisdn is null
        or verified_msisdn !~ '^\+234[789][01][0-9]{8}$' then return 'PHONE_NOT_VERIFIED'; end if;
      insert into netbridge.verified_numbers as n (user_id, msisdn, verified_at)
        values (actor, verified_msisdn, account.phone_confirmed_at)
        on conflict (msisdn) do update set verified_at = excluded.verified_at
          where n.user_id = actor and n.verified_at is distinct from excluded.verified_at
        returning id into target;
      if target is null then
        select id into target from netbridge.verified_numbers where user_id = actor and msisdn = verified_msisdn;
        if target is null then return 'DENIED'; end if;
      end if;
      update netbridge.simulation_recipients set revoked_at = statement_timestamp()
        where user_id = actor and verified_number_id <> target and revoked_at is null;
      update netbridge.verified_numbers set verified_at = null
        where user_id = actor and id <> target and verified_at is not null;
    when 'grant_consent' then
      select n.id into target from netbridge.verified_numbers n
        where n.id = item_id and n.user_id = actor and n.verified_at is not null for share;
      if not found then return 'DENIED'; end if;
      insert into netbridge.simulation_recipients (user_id, verified_number_id, consent_until, revoked_at)
        values (actor, target, statement_timestamp() + interval '30 days', null)
        on conflict (user_id) do update set verified_number_id = excluded.verified_number_id,
          consent_until = excluded.consent_until, revoked_at = null;
    when 'revoke_consent' then
      update netbridge.simulation_recipients set revoked_at = statement_timestamp()
        where user_id = actor and revoked_at is null returning verified_number_id into target;
      if not found then return 'OK'; end if;
    when 'add_device' then
      if clean_label is null or char_length(clean_label) not between 1 and 64
        or clean_label ~ '[[:cntrl:]]' then return 'INVALID_LABEL'; end if;
      if (select count(*) from netbridge.devices where user_id = actor and revoked_at is null) >= 10
        then return 'DEVICE_LIMIT'; end if;
      insert into netbridge.devices (user_id, device_alias) values (actor, clean_label) returning id into target;
    when 'revoke_device' then
      update netbridge.devices set revoked_at = statement_timestamp()
        where id = item_id and user_id = actor and revoked_at is null returning id into target;
      if not found then return 'DENIED'; end if;
    else return 'INVALID_OPERATION';
  end case;

  insert into netbridge.audit_logs (actor_id, action, target_id)
    values (actor, 'recipient_controls:' || operation, target::text);
  return 'OK';
end
$$;

revoke all on function public.netbridge_recipient_controls(),
  public.netbridge_update_recipient_controls(text, uuid, text) from public, anon, authenticated;
grant execute on function public.netbridge_recipient_controls(),
  public.netbridge_update_recipient_controls(text, uuid, text) to authenticated;
