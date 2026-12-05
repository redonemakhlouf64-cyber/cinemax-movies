import { useEffect, useRef, useState } from 'react'
import { Loader2, ShieldCheck, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { signInWithGoogle } from '../../services/auth/auth-service'
import type { AuthUser } from '../../services/auth/auth-service'
import styles from './SignInModal.module.css'

interface SignInModalProps {
  open: boolean
  onClose: () => void
  /** Called after a successful sign-in so playback can resume immediately. */
  onSignedIn?: (user: AuthUser) => void
  /** Human-readable target, e.g. "Play Sintel" or "Resume Episode 3". */
  actionLabel?: string
}

/**
 * The only account surface in CINEMAX.
 *
 * It is never shown on load, never shown while browsing, and never shown on
 * the homepage — it opens solely when a visitor asks to watch something. The
 * copy is fixed by product spec and is intentionally not translated so the
 * Google affordance reads identically for every visitor.
 */
export function SignInModal({ open, onClose, onSignedIn, actionLabel }: SignInModalProps) {
  const { configured, requiredEnv } = useAuth()
  const mountRef = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Reset transient state whenever the modal is reopened for a new action.
  useEffect(() => {
    if (open) {
      setBusy(false)
      setError(null)
    }
  }, [open])

  // Escape closes; focus is moved into the dialog so keyboard users are not
  // stranded behind it.
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.activeElement as HTMLElement | null
    document.getElementById('signin-title')?.focus()
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previous?.focus?.()
    }
  }, [open, onClose])

  // Render the Google button once the dialog is in the DOM.
  useEffect(() => {
    if (!open || !configured || !mountRef.current) return
    let cancelled = false
    setBusy(true)
    signInWithGoogle(mountRef.current)
      .then((user) => {
        if (cancelled) return
        setBusy(false)
        if (user) onSignedIn?.(user)
        else setError('Google sign-in was not completed. Please try again.')
      })
      .catch(() => {
        if (cancelled) return
        setBusy(false)
        setError('Sign-in could not start. Check your connection and try again.')
      })
    return () => {
      cancelled = true
    }
  }, [open, configured, onSignedIn])

  if (!open) return null

  return (
    <div
      className={styles.overlay}
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="signin-title">
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close sign in">
          <X size={20} />
        </button>

        <div className={styles.brand} aria-hidden="true">
          <span className={styles.mark}>C</span>
        </div>

        <h2 id="signin-title" className={styles.title} tabIndex={-1}>
          Sign in to CINEMAX
        </h2>

        <p className={styles.message}>
          Sign in with Google to start watching and save your viewing progress.
        </p>

        {actionLabel ? (
          <p className={styles.action}>
            You were trying to <strong>{actionLabel}</strong>. You&apos;ll return straight to it.
          </p>
        ) : null}

        {configured ? (
          <div className={styles.googleSlot}>
            <div ref={mountRef} id="google-signin-button" />
            {busy ? (
              <p className={styles.status}>
                <Loader2 size={14} className={styles.spin} aria-hidden="true" /> Waiting for Google…
              </p>
            ) : null}
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
          </div>
        ) : (
          <div className={styles.pending}>
            <p className={styles.pendingTitle}>One-time setup required</p>
            <p className={styles.pendingBody}>
              Google sign-in is implemented but not yet enabled for this deployment. Set
              <code className={styles.env}>{requiredEnv}</code> in the repository environment variables and
              add the Pages URL to the authorised redirect URIs.
            </p>
            <a
              className={styles.guide}
              href="https://github.com/redonemakhlouf64-cyber/cinemax-movies/blob/main/reports/GOOGLE_AUTH_IMPLEMENTATION_REPORT.md"
              target="_blank"
              rel="noreferrer"
            >
              Read the setup guide
            </a>
          </div>
        )}

        <p className={styles.note}>
          <ShieldCheck size={13} aria-hidden="true" />
          Browsing stays open to everyone. An account is only asked for when you press play.
        </p>
      </div>
    </div>
  )
}
