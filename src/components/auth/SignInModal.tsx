import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { GoogleSignInButton } from './GoogleSignIn'
import styles from './SignInModal.module.css'

interface SignInModalProps {
  open: boolean
  onClose: () => void
  /** App-relative destination to return to after the OAuth round trip. */
  returnTo?: string
  /** Human-readable target, e.g. "Watch Sintel". */
  actionLabel?: string
}

/**
 * Account entry point. It never appears on page load. The Google button moves
 * the browser into the real Supabase OAuth flow; when the session is restored,
 * OAuthCallback returns the visitor to `returnTo`.
 */
export function SignInModal({ open, onClose, returnTo, actionLabel }: SignInModalProps) {
  const { t } = useLanguage()
  const { user, loading } = useAuth()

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

  if (!open) return null

  return (
    <div
      className={styles.overlay}
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="signin-title" aria-describedby="signin-desc">
        <button type="button" className={styles.close} onClick={onClose} aria-label={t('common.close')}>
          <X size={20} />
        </button>

        <div className={styles.brand} aria-hidden="true">
          <span className={styles.mark}>C</span>
        </div>

        <h2 id="signin-title" className={styles.title} tabIndex={-1}>
          {user ? t('auth.signedInTitle') : t('auth.signInTitle')}
        </h2>

        <p id="signin-desc" className={styles.message}>
          {user ? t('auth.signedInBody') : t('auth.signInBody')}
        </p>

        {actionLabel && !user ? (
          <p className={styles.action}>
            {t('auth.returnToAction')} <strong>{actionLabel}</strong>.
          </p>
        ) : null}

        {loading ? (
          <div className={styles.loading} role="status">
            {t('common.loading')}
          </div>
        ) : user ? (
          <div className={styles.signedIn}>
            <span className={styles.avatar}>
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
              ) : (
                (user.name ?? user.email ?? 'C').slice(0, 1).toUpperCase()
              )}
            </span>
            <span>
              <strong>{user.name ?? user.email ?? t('account.title')}</strong>
              {user.email ? <small>{user.email}</small> : null}
            </span>
            <button type="button" className="btn btn--gold" onClick={onClose}>
              {t('common.close')}
            </button>
          </div>
        ) : (
          <GoogleSignInButton returnTo={returnTo} />
        )}

        {!user ? <p className={styles.newAccount}>{t('auth.newAccount')}</p> : null}

        <p className={styles.note}>{t('auth.browseOpen')}</p>
      </div>
    </div>
  )
}
