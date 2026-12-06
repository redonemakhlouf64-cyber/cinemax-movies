import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  AuthError,
  authErrorMessage,
  getSession,
  onAuthStateChange,
  signInWithGoogle as startGoogleSignIn,
  signOut as performSignOut,
} from '../services/auth/auth-service'
import type { AuthUser } from '../services/auth/auth-service'
import { authConfig } from '../services/supabase/client'

interface AuthContextValue {
  user: AuthUser | null
  session: Session | null
  /** True until the persisted Supabase session has been restored. */
  loading: boolean
  /** True when a public Supabase URL and key are present in this build. */
  configured: boolean
  missingEnv: string[]
  invalidEnv: string[]
  /** True when playback is intentionally gated behind sign-in. */
  requiresAuthForPlayback: boolean
  error: string | null
  signIn: (returnTo?: string) => Promise<void>
  signOut: () => Promise<void>
  clearError: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

/**
 * Real Supabase session state.
 *
 * Browsing is deliberately independent of this provider. When Supabase is
 * unconfigured, the provider reports that fact instead of creating a fake
 * user; verified public-domain playback remains available so the catalogue is
 * not turned into a dead end.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(authConfig.configured)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!authConfig.configured) {
      setLoading(false)
      return
    }

    let active = true
    const unsubscribe = onAuthStateChange((_event, nextSession, nextUser) => {
      if (!active) return
      setSession(nextSession)
      setUser(nextUser)
      setLoading(false)
      if (nextUser) setError(null)
    })

    getSession()
      .then(({ session: restoredSession, user: restoredUser }) => {
        if (!active) return
        setSession(restoredSession)
        setUser(restoredUser)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setError(authErrorMessage(reason))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (returnTo?: string) => {
    setError(null)
    try {
      await startGoogleSignIn(returnTo)
    } catch (reason) {
      const message = reason instanceof AuthError ? reason.message : authErrorMessage(reason)
      setError(message)
      throw reason
    }
  }, [])

  const signOut = useCallback(async () => {
    setError(null)
    try {
      await performSignOut()
      setSession(null)
      setUser(null)
    } catch (reason) {
      setError(authErrorMessage(reason))
      throw reason
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      loading,
      configured: authConfig.configured,
      missingEnv: authConfig.missing,
      invalidEnv: authConfig.invalid,
      requiresAuthForPlayback: authConfig.requireAuthForPlayback,
      error,
      signIn,
      signOut,
      clearError,
    }),
    [user, session, loading, error, signIn, signOut, clearError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
