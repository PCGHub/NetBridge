#!/usr/bin/env python3
"""Render an SQL bundle for a new, dedicated Phase 6 simulation database.

The original reviewed SQL remains byte-for-byte unchanged. No network or
credentials are used by this renderer. Apply via psql --set ON_ERROR_STOP=1
using a direct, TLS-verified Neon admin connection. Runtime roles are not admins.
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SUPABASE = ROOT / 'supabase'
OWNER_ROLES = {
    '20261206210000_managed_call_rooms.sql': ('netbridge_call_pause_owner',),
    '20261207210000_call_room_provisioning.sql': ('netbridge_call_claim_owner', 'netbridge_call_lease_owner'),
}


def block(name: str, source: str) -> str:
    # Only the known local review migrations have an outer BEGIN/COMMIT. The
    # generated bundle owns its transaction; SQL function bodies stay intact.
    if name in (*OWNER_ROLES, '20261209210000_ordinary_call_operations.sql'):
        source, first = re.subn(r'(?m)^begin;\n', '', source, count=1)
        source, last = re.subn(r'(?m)^commit;\s*$', '', source, count=1)
        if (first, last) != (1, 1):
            raise ValueError(f'Unexpected transaction boundary: {name}')
    for role in OWNER_ROLES.get(name, ()):
        pattern = rf'(?m)^create role {role}\b[^;]*;'
        source, changes = re.subn(pattern, lambda m: m[0] + '\n' +
            f'grant {role} to current_user with set true, inherit false;', source)
        if changes != 1:
            raise ValueError(f'Unexpected owner declaration: {name} / {role}')
    return f'\n-- Source: {name}\n{source.strip()}\n'


def render() -> str:
    fixture = (SUPABASE / 'tests/start-fixture.sh').read_text().split("sql <<'SQL'\n")[1].split('\nSQL')[0]
    files = sorted((SUPABASE / 'migrations').glob('*.sql')) + sorted((SUPABASE / 'local-migrations').glob('*.sql'))
    if len(files) != 20:
        raise ValueError('Migration inventory changed; review the dedicated Neon bootstrap before applying')
    guard = """begin;
do $$
begin
  if current_database() !~ '^phase6_[a-z0-9_]+$' then
    raise exception 'Only a dedicated phase6_ database may use this bundle';
  end if;
  if to_regnamespace('auth') is not null or to_regnamespace('netbridge') is not null
     or to_regclass('public.v3_calls') is not null
     or exists (select from pg_roles where rolname in ('anon','authenticated','service_role','netbridge_voicebridge_simulation_bridge')) then
    raise exception 'Refusing a non-empty or shared database/role cluster';
  end if;
  if current_setting('server_version_num')::int < 170000 then
    raise exception 'PostgreSQL 17 or later required for explicit role membership';
  end if;
end
$$;
"""
    setup = block('fixture auth/roles (simulation only)', fixture) + '\ncreate schema extensions;\ncreate extension pgcrypto with schema extensions;\n'
    sql = guard + setup + ''.join(block(f.name, f.read_text()) for f in files)
    sql += """
-- Keep the simulator and every provider disabled until an authorized test.
update netbridge.simulation_wallet set enabled=false, api_enabled=false,
  vtpass_enabled=false, communication_paused=true;
do $$
begin
  if exists (select from netbridge.providers where enabled and environment='live')
     or exists (select from netbridge.vtpass_sandbox_attempts)
     or (select count(*) from pg_tables where schemaname='netbridge') <> 32
     or exists (select from pg_tables where schemaname='netbridge' and not rowsecurity) then
    raise exception 'Unsafe or incomplete isolated schema';
  end if;
end
$$;
commit;
"""
    return sql


if __name__ == '__main__':
    sys.stdout.write(render())
