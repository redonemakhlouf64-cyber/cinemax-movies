/**
 * CINEMAX authentication service.
 *
 * Design constraints:
 *  - CINEMAX is a static GitHub Pages site with NO server of its own, so there
 *    is no backend that could hold a client secret. Google Identity Services
 *    (GIS) is the only Google flow that is safe to run purely client-side: it
 *    never exposes a secret, and the resulting credential is a signed JWT.
 *  - Nothing here is hard-coded. Configuration comes from Vite env vars, which
 *    are public by design (a Google OAuth *client id* is not a secret — it is
 *    meant to ship in the browser). The *client secret*, if one is ever used,
 *    must live only in Google Cloud Console / a backend, never in this repo.
 *  - When unconfigured the service reports `unconfigured` rather than throwing,
 *    so the UI can explain the missing one-time setup instead of breaking.
 *
 * See reports/GOOGLE_AUTH_IMPLEMENTATION_REPORT.md for the exact redirect URLs
 * and console steps required to turn this on.
 */

export type AuthStatus = 'unconfigured' | 'signedOut' | 'signedIn'

export interface AuthUser {
  /** Stable subject from Google — never an email address in storage keys. */
  sub: string
  name: string | null
  email: string | null
  picture: string | null
  /** When the session was established, for the account menu. */
  signedInAt: string
}

const STORAGE_KEY = 'cinemax.auth.session'
const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? ''
const GIS_SRC = 'https://accounts.google.com/gsi/client'

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: Record<string, unknown>) => void
          prompt: (callback?: (notification: { isNotDisplayed?: () => boolean }) => void) => void
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void
          disableAutoSelect: () => void
        }
        oauth2: {
          initTokenClient: (config: Record<string, unknown>) => {
            requestAccessToken: (options?: { prompt?: string }) => void
          }
        }
      }
    }
  }
}

let gisPromise: Promise<boolean> | null = null

/** True when a Google OAuth client id has been provided for this build. */
export function isConfigured(): boolean {
  return CLIENT_ID.trim().length > 0
}

/** Exact env var the build needs, surfaced in the UI when missing. */
export const REQUIRED_ENV = 'VITE_GOOGLE_CLIENT_ID'

function readSession(): AuthUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthUser
    if (!parsed?.sub) return null
    return parsed
  } catch {
    return null
  }
}

function writeSession(user: AuthUser | null): void {
  try {
    if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage disabled — session simply will not persist */
  }
}

/** Loads Google Identity Services once, resolving false if it cannot load. */
function loadGis(): Promise<boolean> {
  if (gisPromise) return gisPromise
  gisPromise = new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false)
    if (window.google?.accounts?.id) return resolve(true)
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.google?.accounts?.id)))
      existing.addEventListener('error', () => resolve(false))
      return
    }
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve(Boolean(window.google?.accounts?.id))
    script.onerror = () => resolve(false)
    document.head.appendChild(script)
  })
  return gisPromise
}

/** Decodes a Google credential JWT payload without verifying it locally. */
function decodeCredential(credential: string): Partial<AuthUser> {
  try {
    const payload = credential.split('.')[1]
    const json = decodeURIComponent(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join(''),
    )
    const data = JSON.parse(json) as Record<string, unknown>
    return {
      sub: typeof data.sub === 'string' ? data.sub : undefined,
      name: typeof data.name === 'string' ? data.name : null,
      email: typeof data.email === 'string' ? data.email : null,
      picture: typeof data.picture === 'string' ? data.picture : null,
    }
  } catch {
    return {}
  }
}

/**
 * Signs the user in with Google.
 *
 * @param mountNode element the GIS button is rendered into
 * @returns the session on success, or null when declined / unconfigured
 */
export async function signInWithGoogle(mountNode: HTMLElement): Promise<AuthUser | null> {
  if (!isConfigured()) return null
  const loaded = await loadGis()
  if (!loaded || !window.google?.accounts?.id) return null

  return new Promise((resolve) => {
    let settled = false
    const finish = (user: AuthUser | null) => {
      if (settled) return
      settled = true
      writeSession(user)
      resolve(user)
    }

    window.google!.accounts.id.initialize({
      client_id: CLIENT_ID,
      callback: (response: { credential?: string }) => {
        if (!response.credential) return finish(null)
        const profile = decodeCredential(response.credential)
        if (!profile.sub) return finish(null)
        finish({
          sub: profile.sub,
          name: profile.name ?? null,
          email: profile.email ?? null,
          picture: profile.picture ?? null,
          signedInAt: new Date().toISOString(),
        })
      },
      auto_select: false,
      cancel_on_tap_outside: true,
    })

    mountNode.innerHTML = ''
    window.google!.accounts.id.renderButton(mountNode, {
      theme: 'filled_black',
      size: 'large',
      width: 320,
      text: 'continue_with',
      shape: 'rectangular',
    })

    // Some browsers suppress the One Tap prompt; the rendered button is the
    // reliable fallback, so this is only a nudge, never an error path.
    window.google!.accounts.id.prompt((notification) => {
      if (notification?.isNotDisplayed?.()) return
    })
  })
}

export function getSession(): AuthUser | null {
  return readSession()
}

export function signOut(): void {
  writeSession(null)
  try {
    window.google?.accounts.id.disableAutoSelect()
  } catch {
    /* GIS not loaded — nothing to disable */
  }
}

/** Subscribes to session changes across this tab. Returns an unsubscribe fn. */
export function subscribe(listener: (user: AuthUser | null) => void): () => void {
  const handler = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) listener(readSession())
  }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}
