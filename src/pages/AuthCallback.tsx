import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, Loader2, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { AuthSetupNotice } from '../components/auth/GoogleSignIn'
import { consumeReturnTo, friendlyAuthError, readAuthCallbackError } from '../services/auth/redirect'
import styles from './AuthCallback.module.css'

export default function AuthCallback() {
  const { user, loading, configured } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [timedOut, setTimedOut] = useState(false)

  // Read OAuth errors from the callback URL. Supabase may have already consumed
  // the code and cleaned the URL, so this is intentionally evaluated per render.
  const callbackError = readAuthCallbackError(window.location.href)

  useEffect(() => {
    if (loading || callbackError || !configured) return
    if (user) {
      navigate(consumeReturnTo(), { replace: true })
      return
    }
    const timer = window.setTimeout(() => setTimedOut(true), 12_000)
    return () => window.clearTimeout(timer)
  }, [user, loading, configured, callbackError, navigate])

  return (
    <main className={`container page ${styles.page}`}>
      <div className={styles.panel} role="status" aria-live="polite">
        <span className={styles.mark} aria-hidden="true">C</span>
        <span className="eyebrow">{t('auth.callbackEyebrow')}</span>

        {callbackError ? (
          <>
            <h1>{t('auth.callbackFailed')}</h1>
            <p className={styles.error} role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              {friendlyAuthError(callbackError.code, callbackError.description)}
            </p>
            <div className={styles.actions}>
              <Link to="/" className="btn btn--gold">{t('auth.backHome')}</Link>
              <Link to="/login" className="btn btn--quiet">{t('auth.retry')}</Link>
            </div>
          </>
        ) : !configured ? (
          <>
            <h1>{t('auth.unavailableTitle')}</h1>
            <AuthSetupNotice />
            <Link to="/" className="btn btn--quiet">{t('auth.backHome')}</Link>
          </>
        ) : loading || !timedOut ? (
          <>
            <h1>{t('auth.callbackTitle')}</h1>
            <p className={styles.body}>
              <Loader2 size={15} className={styles.spin} aria-hidden="true" />
              {t('auth.callbackBody')}
            </p>
          </>
        ) : (
          <>
            <h1>{t('auth.callbackFailed')}</h1>
            <p className={styles.body}>{t('auth.callbackTimeout')}</p>
            <div className={styles.actions}>
              <Link to="/login" className="btn btn--gold">{t('auth.retry')}</Link>
              <Link to="/" className="btn btn--quiet">{t('auth.backHome')}</Link>
            </div>
          </>
        )}

        <p className={styles.secure}>
          <ShieldCheck size={13} aria-hidden="true" />
          {t('auth.secure')}
        </p>
      </div>
    </main>
  )
}
