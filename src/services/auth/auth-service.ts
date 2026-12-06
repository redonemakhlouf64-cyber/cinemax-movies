import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js'
import { authConfig, getSupabase, requireSupabase } from '../supabase/client'
import { buildCallbackUrl, rememberReturnTo } from './redirect'

export interface AuthUser {
  /** Immutable Supabase auth user id (`auth.users.id`). */
  id: string
  email: string | null
  emailConfirmed: boolean
  name: string | null
  avatarUrl: string | null
  provider: string | null
  createdAt: string | null
  lastSignInAt: string | null
}

export class AuthError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message)
    this.name = 'AuthError'
  }
}

function stringMetadata(user: User, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = user.user_metadata?.[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

export function toAuthUser(user: User | null | undefined): AuthUser | null {
  if (!user) return null
  const provider =
    (typeof user.app_metadata?.provider === 'string' && user.app_metadata.provider) ||
    user.identities?.[0]?.provider ||
    null
  return {
    id: user.id,
    email: user.email ?? null,
    emailConfirmed: Boolean(user.email_confirmed_at ?? user.confirmed_at),
    name: stringMetadata(user, 'full_name', 'name', 'display_name', 'preferred_username'),
    avatarUrl: stringMetadata(user, 'avatar_url', 'picture'),
    provider,
    createdAt: user.created_at ?? null,
    lastSignInAt: user.last_sign_in_at ?? null,
  }
}

export function authErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '')
  const lower = message.toLowerCase()
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return 'Google is not enabled for this Supabase project. Enable it under Authentication → Providers → Google, then add the Google client ID and secret.'
  }
  if (lower.includes('redirect')) {
    return 'The OAuth redirect URL is not allowed. Add the exact CINEMAX callback URL to Supabase Authentication → URL Configuration and to the Google OAuth client.'
  }
  if (lower.includes('network') || lower.includes('fetch')) {
    return 'CINEMAX could not reach Supabase. Check your connection and try again.'
  }
  return message || 'Authentication could not be completed.'
}

export async function getSession(): Promise<{ session: Session | null; user: AuthUser | null }> {
  const supabase = getSupabase()
  if (!supabase) return { session: null, user: null }
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new AuthError(authErrorMessage(error), error)
  return { session: data.session, user: toAuthUser(data.session?.user) }
}

/** Server-validated user lookup, used before privileged user-data reads/writes. */
export async function getVerifiedUser(): Promise<AuthUser | null> {
  const supabase = getSupabase()
  if (!supabase) return null
  const { data, error } = await supabase.auth.getUser()
  if (error) {
    if (error.message.toLowerCase().includes('session')) return null
    throw new AuthError(authErrorMessage(error), error)
  }
  return toAuthUser(data.user)
}

/**
 * Starts the real Google OAuth flow through Supabase.
 *
 * Supabase handles state, PKCE and the code exchange. The browser leaves this
 * page for Google and returns to `/auth/callback`; no profile or token is
 * written to a custom localStorage key by CINEMAX.
 */
export async function signInWithGoogle(returnTo?: string): Promise<void> {
  const supabase = requireSupabase()
  if (returnTo) rememberReturnTo(returnTo)
  const redirectTo = buildCallbackUrl(window.location.origin, import.meta.env.BASE_URL)
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  })
  if (error) throw new AuthError(authErrorMessage(error), error)
}

export async function signOut(): Promise<void> {
  const supabase = getSupabase()
  if (!supabase) return
  const { error } = await supabase.auth.signOut()
  if (error) throw new AuthError(authErrorMessage(error), error)
}

export function onAuthStateChange(
  listener: (event: AuthChangeEvent, session: Session | null, user: AuthUser | null) => void,
): () => void {
  const supabase = getSupabase()
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    listener(event, session, toAuthUser(session?.user))
  })
  return () => data.subscription.unsubscribe()
}

export function isAuthConfigured(): boolean {
  return authConfig.configured
}
