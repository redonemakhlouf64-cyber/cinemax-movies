import { Link, useSearchParams } from 'react-router-dom'
import { Bookmark, Clock3, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { GoogleSignInButton } from '../components/auth/GoogleSignIn'
import { sanitizeReturnTo } from '../services/auth/redirect'
import styles from './Login.module.css'

export default function Login() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const [params] = useSearchParams()
  const returnTo = sanitizeReturnTo(params.get('returnTo'), import.meta.env.BASE_URL)
  const action = params.get('action') ?? undefined

  return (
    <main className={`page ${styles.page}`}>
      <div className={`container ${styles.grid}`}>
        <section className={styles.copy}>
          <span className="eyebrow">CINEMAX · {t('auth.accountEyebrow')}</span>
          <h1>{t('auth.accountTitle')}</h1>
          <p>{t('auth.accountBody')}</p>
          <ul className={styles.benefits}>
            <li><Bookmark size={16} aria-hidden="true" />{t('auth.benefitWatchlist')}</li>
            <li><Clock3 size={16} aria-hidden="true" />{t('auth.benefitProgress')}</li>
            <li><ShieldCheck size={16} aria-hidden="true" />{t('auth.benefitPrivate')}</li>
          </ul>
        </section>

        <section className={styles.card} aria-labelledby="login-title">
          {user ? (
            <>
              <span className={styles.mark} aria-hidden="true">C</span>
              <h2 id="login-title">{t('auth.signedInTitle')}</h2>
              <p>{t('auth.signedInBody')}</p>
              <div className={styles.actions}>
                <Link to="/account" className="btn btn--gold">{t('account.title')}</Link>
                <Link to="/" className="btn btn--quiet">{t('auth.backHome')}</Link>
              </div>
            </>
          ) : (
            <>
              <span className={styles.mark} aria-hidden="true">C</span>
              <h2 id="login-title">{t('auth.signInTitle')}</h2>
              <p>{t('auth.signInBody')}</p>
              {action ? <p className={styles.action}>{t('auth.returnToAction')} <strong>{action}</strong>.</p> : null}
              <GoogleSignInButton returnTo={returnTo} />
              <p className={styles.newAccount}>{t('auth.newAccount')}</p>
              <p className={styles.legal}>{t('auth.legal')}</p>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
