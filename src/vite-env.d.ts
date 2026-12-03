/// <reference types="vite/client" />

/**
 * Only browser-safe values belong here: anything prefixed VITE_ is shipped
 * to every visitor. Never add a secret / service_role key.
 */
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  /** The `sb_publishable_...` key (safe for browsers; Row Level Security protects the data). */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
