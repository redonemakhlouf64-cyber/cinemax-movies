import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  SUPABASE_ANON_KEY_ENV,
  SUPABASE_URL_ENV,
  authConfigStatus,
  type AuthConfigStatus,
} from '../auth/config'

const url = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '').trim()
const anonKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '').trim()
const requireAuthEnv = (import.meta.env.VITE_REQUIRE_AUTH_FOR_PLAYBACK as string | undefined) ?? ''

export const authConfig: AuthConfigStatus = authConfigStatus({
  url,
  anonKey,
  requireAuthForPlayback: requireAuthEnv,
})

export { SUPABASE_ANON_KEY_ENV, SUPABASE_URL_ENV }

let client: SupabaseClient | null = null

export function isSupabaseConfigured(): boolean {
  return authConfig.configured
}

/**
 * The only Supabase client in the application. It uses the public anon /
 * publishable key and the browser-managed session. No service-role credential
 * is ever read or shipped.
 */
export function getSupabase(): SupabaseClient | null {
  if (!authConfig.configured) return null
  if (client) return client
  client = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
      storageKey: 'cinemax-auth',
    },
    global: {
      headers: {
        'x-cinemax-client': 'web',
      },
    },
  })
  return client
}

export function requireSupabase(): SupabaseClient {
  const supabase = getSupabase()
  if (!supabase) {
    throw new Error(
      `Supabase is not configured. Set ${SUPABASE_URL_ENV} and ${SUPABASE_ANON_KEY_ENV} for this build.`,
    )
  }
  return supabase
}
