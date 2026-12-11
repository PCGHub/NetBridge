-- Preview-only read capability. Keep the key in the private schema and in
-- VoiceBridge server settings, separate from all Supabase and provider secrets.
create table netbridge.voicebridge_simulation_read_keys (
  issuer text primary key check (issuer ~ '^https://[a-zA-Z0-9.-]+/auth/v1$'),
  key_bytes bytea not null check (octet_length(key_bytes) = 32)
);
alter table netbridge.voicebridge_simulation_read_keys enable row level security;
revoke all on netbridge.voicebridge_simulation_read_keys from public, anon, authenticated, service_role;

create function public.netbridge_verify_voicebridge_simulation_read(
  verified_issuer text, verified_subject uuid, requested_order uuid, expires_at bigint, signature text
)
returns table (id uuid, product_id text, state text, created_at timestamptz)
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  now_seconds bigint := floor(extract(epoch from clock_timestamp()));
  key_bytes bytea;
  expected bytea;
  received bytea;
  difference integer := 0;
begin
  if verified_issuer is null or char_length(verified_issuer) > 200
    or verified_subject is null or requested_order is null
    or expires_at is null or expires_at < now_seconds or expires_at > now_seconds + 30
    or signature is null or signature !~ '^[0-9a-f]{64}$' then return; end if;

  select k.key_bytes into key_bytes from netbridge.voicebridge_simulation_read_keys k
    where k.issuer = verified_issuer;
  if not found then return; end if;

  expected := extensions.hmac(
    convert_to(concat_ws(chr(10), 'netbridge-simulation-read-v1', verified_issuer,
      verified_subject::text, requested_order::text, expires_at::text), 'UTF8'),
    key_bytes, 'sha256'
  );
  received := decode(signature, 'hex');
  for i in 0..31 loop
    difference := difference | (get_byte(expected,i) # get_byte(received,i));
  end loop;
  if difference <> 0 then return; end if;

  return query select * from public.netbridge_read_voicebridge_simulation_order(
    verified_issuer, verified_subject, requested_order
  );
end;
$$;
revoke all on function public.netbridge_verify_voicebridge_simulation_read(text,uuid,uuid,bigint,text)
  from public, anon, authenticated, service_role;
grant execute on function public.netbridge_verify_voicebridge_simulation_read(text,uuid,uuid,bigint,text) to anon;
