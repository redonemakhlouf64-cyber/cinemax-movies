/**
 * OAuth redirect helpers.
 *
 * The destination is stored in sessionStorage for the duration of the OAuth
 * round trip. Only same-app paths are accepted, so a crafted `returnTo` cannot
 * turn the callback into an open redirect.
 */

export const RETURN_TO_KEY = 'cinemax.auth.returnTo'
export const AUTH_CALLBACK_PATH = '/auth/callback'
export const LOGIN_PATH = '/login'

const BLOCKED_PREFIXES = [AUTH_CALLBACK_PATH, LOGIN_PATH]

export function sanitizeReturnTo(value: string | null | undefined, basePath = '/'): string {
  const raw = (value ?? '').trim()
  if (!raw) return '/'
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/'

  let path = raw
  const normalizedBase = `/${basePath.replace(/^\/+|\/+$/g, '')}/`
  if (normalizedBase !== '//' && normalizedBase !== '/' && path.startsWith(normalizedBase)) {
    path = `/${path.slice(normalizedBase.length)}`
  }

  if (path === '' || path === '/') return '/'
  if (!path.startsWith('/') || path.startsWith('//')) return '/'
  if (BLOCKED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}?`) || path.startsWith(`${prefix}#`))) {
    return '/'
  }
  return path
}

export function buildCallbackUrl(origin: string, baseUrl: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return new URL('auth/callback', new URL(base, origin)).toString()
}

export interface AuthCallbackError {
  code: string | null
  description: string
}

function paramsFromHash(hash: string): URLSearchParams {
  return new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)
}

/** Reads OAuth errors from either the query string or the URL fragment. */
export function readAuthCallbackError(href: string): AuthCallbackError | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }

  const query = url.searchParams
  const hash = paramsFromHash(url.hash)
  const code = query.get('error_code') ?? query.get('error') ?? hash.get('error_code') ?? hash.get('error')
  const description =
    query.get('error_description') ??
    hash.get('error_description') ??
    (code ? 'Authentication could not be completed.' : '')
  if (!code && !description) return null
  return { code: code ?? null, description: decodeURIComponent(description.replace(/\+/g, ' ')) }
}

export function friendlyAuthError(code: string | null, description: string): string {
  const combined = `${code ?? ''} ${description}`.toLowerCase()
  if (combined.includes('redirect_uri_mismatch')) {
    return 'Google rejected the redirect URI. Add the exact CINEMAX callback URL to the Google OAuth client and to Supabase Authentication → URL Configuration.'
  }
  if (combined.includes('provider is not enabled') || combined.includes('unsupported provider')) {
    return 'Google is not enabled for this Supabase project. Enable the Google provider in Supabase Authentication → Providers and add its client ID and secret.'
  }
  if (combined.includes('otp_expired') || combined.includes('expired')) {
    return 'This sign-in link has expired. Please start again from the CINEMAX sign-in dialog.'
  }
  if (combined.includes('access_denied')) {
    return 'Sign-in was cancelled or access was denied. You can try again whenever you are ready.'
  }
  return description || 'Sign-in could not be completed. Please try again.'
}

export function rememberReturnTo(path: string, storage: Storage | null = typeof window !== 'undefined' ? window.sessionStorage : null): void {
  if (!storage) return
  try {
    storage.setItem(RETURN_TO_KEY, sanitizeReturnTo(path))
  } catch {
    /* private mode or storage disabled */
  }
}

export function consumeReturnTo(storage: Storage | null = typeof window !== 'undefined' ? window.sessionStorage : null): string {
  if (!storage) return '/'
  try {
    const saved = storage.getItem(RETURN_TO_KEY)
    storage.removeItem(RETURN_TO_KEY)
    return sanitizeReturnTo(saved)
  } catch {
    return '/'
  }
}
