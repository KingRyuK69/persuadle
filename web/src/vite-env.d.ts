/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_KEY?: string;
  /** Any of google, microsoft and email, separated by commas. */
  readonly VITE_SIGN_IN_WAYS?: string;
  readonly VITE_SUPPORT_URL?: string;
}
