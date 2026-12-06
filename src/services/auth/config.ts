/**
 * Public authentication configuration helpers.
 *
 * Only values that are safe to ship in a browser are accepted here. A Supabase
 * `service_role` key (or the newer `sb_secret_…` key) must never reach the
 * frontend, so those are rejected explicitly if an operator pastes one into
 * the public build variables by mistake.
 */

export const SUPABASE_URL_ENV = 'VITE_SUPABASE_URL'
export const SUPABASE_ANON_KEY_ENV = 'VITE_SUPABASE_ANON_KEY'
export const REQUIRE_AUTH_ENV = 'VITE_REQUIRE_AUTH_FOR_PLAYBACK'

export interface AuthConfigInput {
  url?: string | null
  anonKey?: string | null
  requireAuthForPlayback?: string | null
}

export interface AuthConfigStatus {
  configured: boolean
  missing: string[]
  invalid: string[]
  requireAuthForPlayback: boolean
}

/** Accept hosted Supabase projects and local development URLs. */
export function isValidSupabaseUrl(value: string | null | undefined): boolean {
  const raw = (value ?? '').trim()
  if (!raw) return false
  try {
    const url = new URL(raw)
    if (url.protocol === 'https:') return true
    return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  } catch {
    return false
  }
}

interface JwtPayload {
  role?: unknown
  [key: string]: unknown
}

function decodeJwtPayload(token: string): JwtPayload | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const json = atob(padded)
    const bytes = Array.from(json, (char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')
    const parsed = JSON.parse(decodeURIComponent(bytes)) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as JwtPayload) : null
  } catch {
    return null
  }
}

/**
 * A public key is either a legacy anon JWT or a publishable key. Anything that
 * identifies itself as a server/secret key is refused.
 */
export function isValidPublicAnonKey(value: string | null | undefined): boolean {
  const key = (value ?? '').trim()
  if (!key || key.length < 20) return false
  if (/^sb_secret_/i.test(key) || /service[_-]?role/i.test(key)) return false
  if (key.startsWith('sb_publishable_')) return true
  const payload = decodeJwtPayload(key)
  if (!payload) return false
  return payload.role !== 'service_role'
}

export function parseBooleanFlag(value: string | null | undefined, fallback: boolean): boolean {
  const raw = (value ?? '').trim().toLowerCase()
  if (!raw) return fallback
  if (['1', 'true', 'yes', 'on'].includes(raw)) return true
  if (['0', 'false', 'no', 'off'].includes(raw)) return false
  return fallback
}

/**
 * `requireAuthForPlayback` defaults to true whenever Supabase is configured.
 * When it is not configured, verified public-domain playback remains usable
 * instead of turning the site into a dead end.
 */
export function authConfigStatus(input: AuthConfigInput = {}): AuthConfigStatus {
  const url = (input.url ?? '').trim()
  const anonKey = (input.anonKey ?? '').trim()
  const missing: string[] = []
  const invalid: string[] = []

  if (!url) missing.push(SUPABASE_URL_ENV)
  else if (!isValidSupabaseUrl(url)) invalid.push(SUPABASE_URL_ENV)

  if (!anonKey) missing.push(SUPABASE_ANON_KEY_ENV)
  else if (!isValidPublicAnonKey(anonKey)) invalid.push(SUPABASE_ANON_KEY_ENV)

  const configured = Boolean(url && anonKey && !invalid.length)
  return {
    configured,
    missing,
    invalid,
    requireAuthForPlayback: parseBooleanFlag(input.requireAuthForPlayback, configured),
  }
}
