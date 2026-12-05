import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  getSession,
  isConfigured,
  signOut as clearSession,
  subscribe,
  REQUIRED_ENV,
} from '../services/auth/auth-service'
import type { AuthUser } from '../services/auth/auth-service'

interface AuthContextValue {
  user: AuthUser | null
  /** True when a Google OAuth client id is present in this build. */
  configured: boolean
  /** Name of the env var the operator must set, for the setup hint. */
  requiredEnv: string
  signOut: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

/**
 * Holds the signed-in user for the whole app.
 *
 * Browsing never depends on this: every page renders fully whether or not a
 * session exists. Only the watch/play actions consult it, so a visitor can
 * explore the entire catalogue without an account.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getSession())

  useEffect(() => subscribe(setUser), [])

  const signOut = useCallback(() => {
    clearSession()
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      configured: isConfigured(),
      requiredEnv: REQUIRED_ENV,
      signOut,
    }),
    [user, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
