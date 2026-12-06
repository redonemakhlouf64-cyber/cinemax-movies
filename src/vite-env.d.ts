/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly BASE_URL: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_REQUIRE_AUTH_FOR_PLAYBACK?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
