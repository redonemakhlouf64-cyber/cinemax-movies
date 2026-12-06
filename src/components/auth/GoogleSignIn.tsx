import { useState } from 'react'
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import styles from './GoogleSignIn.module.css'

/** Official four-colour Google mark, inline so no third-party script runs. */
export function GoogleMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.14-3.09-.4-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.97-6.19a24 24 0 0 0 0 21.56l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

export function AuthSetupNotice({ compact = false }: { compact?: boolean }) {
  const { t } = useLanguage()
  const { missingEnv, invalidEnv } = useAuth()
  const variables = missingEnv.length ? missingEnv : invalidEnv

  return (
    <div className={`${styles.setup} ${compact ? styles.setupCompact : ''}`} role="status">
      <span className={styles.setupIcon} aria-hidden="true">
        <AlertCircle size={18} />
      </span>
      <div>
        <strong>{t('auth.setupTitle')}</strong>
        <p>{t('auth.setupBody')}</p>
        {variables.length ? (
          <div className={styles.envList} aria-label="Missing environment variables">
            {variables.map((name) => (
              <code key={name}>{name}</code>
            ))}
          </div>
        ) : null}
        {invalidEnv.length ? <p className={styles.invalid}>{t('auth.setupInvalid')}</p> : null}
        <p className={styles.setupHint}>{t('auth.setupHint')}</p>
        <a className={styles.guide} href="https://supabase.com/docs/guides/auth/social-login/auth-google" target="_blank" rel="noreferrer">
          {t('auth.setupGuide')}
        </a>
      </div>
    </div>
  )
}

interface GoogleSignInButtonProps {
  returnTo?: string
  className?: string
}

export function GoogleSignInButton({ returnTo, className = '' }: GoogleSignInButtonProps) {
  const { t } = useLanguage()
  const { configured, signIn } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!configured) return <AuthSetupNotice compact />

  const start = async () => {
    setBusy(true)
    setError(null)
    try {
      await signIn(returnTo)
    } catch (reason) {
      setBusy(false)
      setError(reason instanceof Error ? reason.message : t('auth.errorStart'))
    }
  }

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={`${styles.googleButton} ${className}`}
        onClick={start}
        disabled={busy}
        aria-busy={busy}
        data-testid="google-signin"
      >
        <span className={styles.googleIcon}>
          {busy ? <Loader2 size={18} className={styles.spin} aria-hidden="true" /> : <GoogleMark size={19} />}
        </span>
        <span>{busy ? t('auth.redirecting') : t('auth.continueGoogle')}</span>
      </button>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <p className={styles.security}>
        <ShieldCheck size={13} aria-hidden="true" />
        {t('auth.secure')}
      </p>
    </div>
  )
}
