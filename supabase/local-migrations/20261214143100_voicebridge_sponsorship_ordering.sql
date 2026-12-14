-- Install only in the isolated simulator. Keep terminal markers for its lifetime.
create table netbridge.voicebridge_sponsorship_events (
  issuer text not null,
  call_id uuid not null,
  caller_subject uuid not null,
  recipient_subject uuid not null,
  terminal boolean not null default false,
  linked_caller uuid,
  linked_recipient uuid,
  primary key (issuer, call_id)
);
alter table netbridge.voicebridge_sponsorship_events enable row level security;
revoke all on netbridge.voicebridge_sponsorship_events
  from public, anon, authenticated, service_role, netbridge_simulation_worker, netbridge_voicebridge_simulation_bridge;

alter function public.netbridge_apply_voicebridge_simulated_call(text,uuid,uuid,uuid,text)
  rename to netbridge_apply_voicebridge_simulated_call_unordered;
revoke all on function public.netbridge_apply_voicebridge_simulated_call_unordered(text,uuid,uuid,uuid,text)
  from netbridge_voicebridge_simulation_bridge;

create function public.netbridge_apply_voicebridge_simulated_call(
  verified_issuer text, verified_caller uuid, verified_recipient uuid,
  voicebridge_call_id uuid, operation text
)
returns text language plpgsql security definer set search_path = pg_catalog as $$
declare
  entry netbridge.voicebridge_sponsorship_events;
  result text;
  activation netbridge.call_activations;
begin
  if verified_issuer is null or verified_issuer !~ '^https://[a-zA-Z0-9.-]+/auth/v1$'
    or verified_caller is null or verified_recipient is null or verified_caller = verified_recipient
    or voicebridge_call_id is null or operation is null or operation not in ('invite', 'cancel') then return 'DENIED'; end if;

  -- The unique key and row lock serialize delivery across separate workers.
  insert into netbridge.voicebridge_sponsorship_events (issuer, call_id, caller_subject, recipient_subject)
    values (verified_issuer, voicebridge_call_id, verified_caller, verified_recipient)
    on conflict do nothing;
  select * into strict entry from netbridge.voicebridge_sponsorship_events as event
    where event.issuer = verified_issuer and event.call_id = voicebridge_call_id for update;
  if entry.caller_subject <> verified_caller or entry.recipient_subject <> verified_recipient then return 'DENIED'; end if;
  if entry.terminal then return case when operation = 'cancel' then 'OK' else 'CLOSED' end; end if;

  if operation = 'invite' then
    result := public.netbridge_apply_voicebridge_simulated_call_unordered(
      verified_issuer, verified_caller, verified_recipient, voicebridge_call_id, operation);
    if result = 'OK' then
      update netbridge.voicebridge_sponsorship_events as event
        set linked_caller = caller_link.netbridge_user_id, linked_recipient = peer_link.netbridge_user_id
        from netbridge.voicebridge_simulation_identities caller_link, netbridge.voicebridge_simulation_identities peer_link
        where event.issuer = verified_issuer and event.call_id = voicebridge_call_id
          and caller_link.issuer = verified_issuer and caller_link.subject = verified_caller
          and peer_link.issuer = verified_issuer and peer_link.subject = verified_recipient;
    end if;
    return result;
  end if;

  -- Same wallet/activation lock order as the settlement worker. Closing works
  -- even after the identity link is revoked or the invitation has expired.
  if entry.linked_caller is not null then
    perform 1 from netbridge.simulation_wallet where singleton for update;
    select * into activation from netbridge.call_activations
      where caller_id = entry.linked_caller and recipient_id = entry.linked_recipient
        and request_key = voicebridge_call_id for update;
    if found then
      update netbridge.call_activations set cancelled_at = coalesce(cancelled_at, clock_timestamp())
        where id = activation.id;
      -- This ledger belongs exclusively to the isolated simulator.
      if exists (select from netbridge.simulation_orders where id = activation.order_id
          and state in ('reserved','pending','unknown')) then
        perform netbridge.settle_simulation(activation.order_id, 'failed');
      end if;
    end if;
  end if;
  update netbridge.voicebridge_sponsorship_events as event set terminal = true
    where event.issuer = verified_issuer and event.call_id = voicebridge_call_id;
  return 'OK';
end;
$$;
revoke all on function public.netbridge_apply_voicebridge_simulated_call(text,uuid,uuid,uuid,text)
  from public, anon, authenticated, service_role, netbridge_simulation_worker;
grant execute on function public.netbridge_apply_voicebridge_simulated_call(text,uuid,uuid,uuid,text)
  to netbridge_voicebridge_simulation_bridge;
