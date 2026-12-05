import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { authConfig } from './auth-config';

export async function authClient(writable = false) {
  const config = authConfig();
  if (!config) return null;
  const jar = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: { httpOnly: true, secure: config.secure, sameSite: 'lax' },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: entries => {
        if (writable) {
          for (const { name, value, options } of entries) jar.set(name, value, options);
        }
      },
    },
  });
}
