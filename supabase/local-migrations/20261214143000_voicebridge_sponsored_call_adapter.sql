-- Dedicated simulation database only. A server login may be granted this
-- role by the operator. Browser roles and the settlement worker cannot use it.
create role netbridge_voicebridge_simulation_bridge nologin;
grant usage on schema public to netbridge_voicebridge_simulation_bridge;

create function public.netbridge_apply_voicebridge_simulated_call(
  verified_issuer text, verified_caller uuid, verified_recipient uuid,
  voicebridge_call_id uuid, operation text
)
returns text
language plpgsql volatile security definer
set search_path = pg_catalog
as $$
declare
  linked_caller uuid;
  linked_recipient uuid;
  activation uuid;
  prior_actor text;
  result text;
begin
  if voicebridge_call_id is null or operation is null or operation not in ('invite','cancel') then
    return 'DENIED';
  end if;
  select netbridge_user_id into linked_caller
    from netbridge.voicebridge_simulation_identities
    where issuer = verified_issuer and subject = verified_caller and revoked_at is null for share;
  select netbridge_user_id into linked_recipient
    from netbridge.voicebridge_simulation_identities
    where issuer = verified_issuer and subject = verified_recipient and revoked_at is null for share;
  if linked_caller is null or linked_recipient is null or linked_caller = linked_recipient then
    return 'DENIED';
  end if;

  if operation = 'cancel' then
    select id into activation from netbridge.call_activations
      where caller_id = linked_caller and recipient_id = linked_recipient and request_key = voicebridge_call_id;
    if activation is null then return 'DENIED'; end if;
  end if;

  -- Reuse the invitation and reservation policy under the mapped actor. The
  -- scoped claim is restored before returning to other SQL in this transaction.
  prior_actor := current_setting('request.jwt.claim.sub', true);
  perform set_config('request.jwt.claim.sub', linked_caller::text, true);
  if operation = 'invite' then
    result := public.netbridge_call_action('invite', linked_recipient, voicebridge_call_id);
  else
    result := public.netbridge_call_action('cancel', activation);
  end if;
  perform set_config('request.jwt.claim.sub', coalesce(prior_actor, ''), true);
  return result;
end;
$$;

revoke all on function public.netbridge_apply_voicebridge_simulated_call(text,uuid,uuid,uuid,text)
  from public, anon, authenticated, service_role, netbridge_simulation_worker;
grant execute on function public.netbridge_apply_voicebridge_simulated_call(text,uuid,uuid,uuid,text)
  to netbridge_voicebridge_simulation_bridge;
