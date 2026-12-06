function origin(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const validProtocol = url.protocol === 'https:' || (loopback && url.protocol === 'http:');
    if (!validProtocol || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function authConfig() {
  const url = origin(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const appOrigin = origin(process.env.NETBRIDGE_APP_ORIGIN);
  if (!url || !key?.startsWith('sb_publishable_') || !appOrigin) return null;
  return { url, key, appOrigin, secure: appOrigin.startsWith('https:') };
}
