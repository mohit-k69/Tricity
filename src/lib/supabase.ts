import {createClient} from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** True for `sb_secret_...` keys and legacy JWT keys whose role is service_role. */
function isPrivilegedKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return (JSON.parse(json) as {role?: string}).role === 'service_role';
  } catch {
    return false;
  }
}

if (!url || !publishableKey) {
  throw new Error(
    'Missing Supabase settings. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local (see .env.example).',
  );
}

// Everything VITE_-prefixed is bundled into the page, so refuse a server key outright.
if (isPrivilegedKey(publishableKey)) {
  throw new Error(
    'VITE_SUPABASE_PUBLISHABLE_KEY must be the sb_publishable_... key. Never put a secret or service_role key in the browser.',
  );
}

/** The one browser Supabase client. Row Level Security decides what it can read and write. */
export const supabase = createClient(url, publishableKey);
