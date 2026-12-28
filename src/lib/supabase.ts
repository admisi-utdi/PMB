import { createBrowserClient } from '@supabase/ssr';

export function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function createPmbClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Konfigurasi Supabase belum tersedia.');
  return createBrowserClient(url, key,{cookieOptions:{sameSite:'lax',secure:typeof window!=='undefined'&&window.location.protocol==='https:'}});
}
