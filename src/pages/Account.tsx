import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Bookmark,
  Check,
  Clock3,
  Loader2,
  LogOut,
  Mail,
  Settings,
  ShieldCheck,
  Star,
  UserRound,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { usePlayback } from '../context/PlaybackContext'
import { useWatchlist } from '../context/WatchlistContext'
import { usePageMeta } from '../hooks/usePageMeta'
import { GoogleSignInButton, AuthSetupNotice } from '../components/auth/GoogleSignIn'
import { ContinueWatching } from '../components/home/ContinueWatching'
import { TitleCard } from '../components/title/TitleCard'
import { MovieGrid } from '../components/title/MovieGrid'
import { fetchProfile, fetchRatings, updateDisplayName, type StoredRating, type UserProfile } from '../services/user-data'
import { formatDate } from '../i18n'
import styles from './Account.module.css'

type Tab = 'profile' | 'watchlist' | 'progress' | 'ratings' | 'settings'
const TABS: Tab[] = ['profile', 'watchlist', 'progress', 'ratings', 'settings']

function initial(name: string | null, email: string | null): string {
  return (name ?? email ?? 'C').trim().slice(0, 1).toUpperCase()
}

export default function Account() {
  const { t, lang, toggleLang } = useLanguage()
  const { user, loading: authLoading, configured, signOut } = useAuth()
  const { items, favorites, syncState, syncError } = useWatchlist()
  const { continueWatching, clearProgress, syncError: playbackError } = usePlayback()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') as Tab | null
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'profile'

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [ratings, setRatings] = useState<StoredRating[] | null>(null)
  const [ratingsError, setRatingsError] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  usePageMeta({
    title: `${t('account.title')} — CINEMAX`,
    description: t('account.body'),
    noindex: true,
  })

  useEffect(() => {
    if (!user) {
      setProfile(null)
      setProfileError(null)
      return
    }
    setDisplayName(user.name ?? '')
    let active = true
    fetchProfile(user.id)
      .then((value) => {
        if (!active) return
        setProfile(value)
        setDisplayName(value.displayName ?? user.name ?? '')
      })
      .catch((reason: unknown) => {
        if (!active) return
        setProfileError(reason instanceof Error ? reason.message : t('account.profileError'))
      })
    return () => {
      active = false
    }
  }, [user, t])

  useEffect(() => {
    if (!user || tab !== 'ratings' || ratings) return
    let active = true
    setRatingsError(null)
    fetchRatings(user.id)
      .then((rows) => {
        if (active) setRatings(rows)
      })
      .catch((reason: unknown) => {
        if (active) setRatingsError(reason instanceof Error ? reason.message : t('account.ratingsError'))
      })
    return () => {
      active = false
    }
  }, [user, tab, ratings, t])

  const joined = useMemo(() => {
    const value = profile?.createdAt ?? user?.createdAt
    return value ? formatDate(value.slice(0, 10), lang) : null
  }, [profile?.createdAt, user?.createdAt, lang])

  const setTab = (next: Tab) => {
    const nextParams = new URLSearchParams(params)
    nextParams.set('tab', next)
    setParams(nextParams, { replace: true })
  }

  const saveName = async () => {
    if (!user) return
    setSaving(true)
    setLocalError(null)
    setSaved(false)
    try {
      const updated = await updateDisplayName(user.id, displayName)
      setProfile(updated)
      setDisplayName(updated.displayName ?? '')
      setSaved(true)
    } catch (reason) {
      setLocalError(reason instanceof Error ? reason.message : t('account.saveError'))
    } finally {
      setSaving(false)
    }
  }

  const logout = async () => {
    setLocalError(null)
    try {
      await signOut()
      navigate('/', { replace: true })
    } catch (reason) {
      setLocalError(reason instanceof Error ? reason.message : t('account.signOutError'))
    }
  }

  if (authLoading) {
    return (
      <div className={`container page ${styles.page}`}>
        <div className={styles.loading} role="status">
          <Loader2 size={18} className={styles.spin} aria-hidden="true" /> {t('common.loading')}
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <main className={`container page ${styles.page}`}>
        <div className={styles.guest}>
          <span className={styles.guestMark} aria-hidden="true">C</span>
          <span className="eyebrow">CINEMAX · {t('auth.accountEyebrow')}</span>
          <h1>{t('account.guestTitle')}</h1>
          <p>{t('account.guestBody')}</p>
          {configured ? (
            <GoogleSignInButton returnTo="/account" />
          ) : (
            <AuthSetupNotice />
          )}
          <div className={styles.guestLocal}>
            <span><Bookmark size={14} aria-hidden="true" /> {items.length} {t('watchlist.count')}</span>
            <span><Clock3 size={14} aria-hidden="true" /> {continueWatching.length} {t('account.inProgress')}</span>
            <Link to="/browse" className={styles.guestLink}>{t('nav.discover')}</Link>
          </div>
          {!configured ? (
            <p className={styles.localNote}>{t('account.localNote')}</p>
          ) : null}
        </div>
      </main>
    )
  }

  const name = profile?.displayName ?? user.name ?? user.email ?? t('account.title')
  const avatar = profile?.avatarUrl ?? user.avatarUrl
  const accountSyncError = syncError ?? playbackError

  return (
    <main className={`container page ${styles.page}`}>
      <header className={styles.header}>
        <div className={styles.identity}>
          <span className={styles.avatar}>
            {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> : initial(name, user.email)}
          </span>
          <div>
            <span className="eyebrow">CINEMAX · {t('account.signedIn')}</span>
            <h1>{name}</h1>
            <p><Mail size={13} aria-hidden="true" /> {user.email ?? t('account.noEmail')}</p>
          </div>
        </div>
        <button type="button" className="btn btn--quiet" onClick={logout}>
          <LogOut size={15} aria-hidden="true" /> {t('account.signOut')}
        </button>
      </header>

      <nav className={styles.tabs} aria-label={t('account.title')}>
        {TABS.map((entry) => (
          <button
            key={entry}
            type="button"
            className={`${styles.tab} ${tab === entry ? styles.tabActive : ''}`}
            aria-current={tab === entry ? 'page' : undefined}
            onClick={() => setTab(entry)}
          >
            {entry === 'profile' ? <UserRound size={14} /> : null}
            {entry === 'watchlist' ? <Bookmark size={14} /> : null}
            {entry === 'progress' ? <Clock3 size={14} /> : null}
            {entry === 'ratings' ? <Star size={14} /> : null}
            {entry === 'settings' ? <Settings size={14} /> : null}
            {t(`account.tab.${entry}`)}
          </button>
        ))}
      </nav>

      {accountSyncError ? (
        <div className={styles.warning} role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <div>
            <strong>{t('account.syncWarning')}</strong>
            <p>{accountSyncError}</p>
          </div>
        </div>
      ) : null}
      {localError ? (
        <div className={styles.warning} role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <p>{localError}</p>
        </div>
      ) : null}

      {tab === 'profile' ? (
        <section className={styles.section}>
          <div className={styles.profileGrid}>
            <article className={styles.card}>
              <span className="eyebrow">{t('account.identity')}</span>
              <dl className={styles.details}>
                <div><dt>{t('account.displayName')}</dt><dd>{name}</dd></div>
                <div><dt>{t('account.email')}</dt><dd>{user.email ?? t('account.noEmail')}</dd></div>
                <div><dt>{t('account.provider')}</dt><dd className={styles.capitalize}>{user.provider ?? 'Google'}</dd></div>
                <div><dt>{t('account.memberSince')}</dt><dd>{joined ?? t('common.na')}</dd></div>
                <div><dt>{t('account.status')}</dt><dd><ShieldCheck size={13} aria-hidden="true" /> {user.emailConfirmed ? t('account.verified') : t('account.unverified')}</dd></div>
                <div><dt>{t('account.identifier')}</dt><dd><code>{user.id.slice(0, 8)}…</code></dd></div>
              </dl>
              {profileError ? <p className={styles.inlineError}>{profileError}</p> : null}
            </article>
            <article className={styles.card}>
              <span className="eyebrow">{t('account.activity')}</span>
              <div className={styles.stats}>
                <button type="button" onClick={() => setTab('watchlist')}>
                  <strong>{items.length}</strong><span>{t('account.tab.watchlist')}</span>
                </button>
                <button type="button" onClick={() => setTab('progress')}>
                  <strong>{continueWatching.length}</strong><span>{t('account.inProgress')}</span>
                </button>
                <button type="button" onClick={() => setTab('ratings')}>
                  <strong>{ratings?.length ?? '—'}</strong><span>{t('account.tab.ratings')}</span>
                </button>
              </div>
              <p className={styles.syncState}>
                {syncState === 'synced' ? <><Check size={13} /> {t('account.synced')}</> : null}
                {syncState === 'loading' ? <><Loader2 size={13} className={styles.spin} /> {t('account.syncing')}</> : null}
                {syncState === 'error' ? <><AlertTriangle size={13} /> {t('account.syncStopped')}</> : null}
              </p>
              <Link to="/watchlist" className="btn btn--quiet">{t('account.openWatchlist')}</Link>
            </article>
          </div>
        </section>
      ) : null}

      {tab === 'watchlist' ? (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <div><span className="eyebrow">{t('account.savedEyebrow')}</span><h2>{t('account.tab.watchlist')}</h2></div>
            <Link to="/watchlist" className="btn btn--quiet">{t('account.openWatchlist')}</Link>
          </div>
          {items.length ? (
            <MovieGrid>{items.slice(0, 12).map((item) => <TitleCard key={item.id} item={item} />)}</MovieGrid>
          ) : (
            <div className={styles.empty}><Bookmark size={26} /><p>{t('watchlist.empty.body')}</p><Link to="/browse" className="btn btn--gold">{t('nav.discover')}</Link></div>
          )}
          {favorites.length ? <p className={styles.muted}>{favorites.length} {t('favorites.title').toLowerCase()}</p> : null}
        </section>
      ) : null}

      {tab === 'progress' ? (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <div><span className="eyebrow">{t('account.progressEyebrow')}</span><h2>{t('account.tab.progress')}</h2></div>
            {continueWatching.length ? <button type="button" className="btn btn--quiet" onClick={clearProgress}>{t('account.clearProgress')}</button> : null}
          </div>
          {continueWatching.length ? <ContinueWatching /> : <div className={styles.empty}><Clock3 size={26} /><p>{t('account.noProgress')}</p><Link to="/browse?watchable=1" className="btn btn--gold">{t('section.watchable')}</Link></div>}
        </section>
      ) : null}

      {tab === 'ratings' ? (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <div><span className="eyebrow">{t('account.ratingsEyebrow')}</span><h2>{t('account.tab.ratings')}</h2></div>
          </div>
          {ratingsError ? <p className={styles.inlineError}>{ratingsError}</p> : null}
          {!ratings && !ratingsError ? <p className={styles.loading}><Loader2 size={16} className={styles.spin} /> {t('common.loading')}</p> : null}
          {ratings?.length ? (
            <div className={styles.ratingList}>
              {ratings.map((rating) => (
                <article key={rating.titleId} className={styles.ratingRow}>
                  <div>
                    <Link to={`/title/${rating.titleId}`}>{rating.title || rating.titleId}</Link>
                    <span>{formatDate(rating.updatedAt.slice(0, 10), lang)}</span>
                    {rating.review ? <p>{rating.review}</p> : null}
                  </div>
                  <strong>{rating.score}/10</strong>
                </article>
              ))}
            </div>
          ) : null}
          {ratings && !ratings.length ? <div className={styles.empty}><Star size={26} /><p>{t('account.noRatings')}</p><Link to="/browse" className="btn btn--gold">{t('nav.discover')}</Link></div> : null}
        </section>
      ) : null}

      {tab === 'settings' ? (
        <section className={styles.section}>
          <div className={styles.sectionHead}><div><span className="eyebrow">{t('account.settingsEyebrow')}</span><h2>{t('account.tab.settings')}</h2></div></div>
          <div className={styles.settingsGrid}>
            <article className={styles.card}>
              <label className={styles.label} htmlFor="display-name">{t('account.displayName')}</label>
              <input
                id="display-name"
                className={styles.input}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={80}
                autoComplete="name"
              />
              <button type="button" className="btn btn--gold" onClick={saveName} disabled={saving || !displayName.trim()}>
                {saving ? <Loader2 size={14} className={styles.spin} /> : <Check size={14} />} {t('account.save')}
              </button>
              {saved ? <p className={styles.success} role="status">{t('account.saved')}</p> : null}
            </article>
            <article className={styles.card}>
              <span className={styles.label}>{t('account.language')}</span>
              <p className={styles.muted}>{lang === 'en' ? 'English' : 'العربية'}</p>
              <button type="button" className="btn btn--quiet" onClick={toggleLang}>{t('account.switchLanguage')}</button>
              <span className={styles.label}>{t('account.session')}</span>
              <p className={styles.muted}>{t('account.sessionBody')}</p>
              <button type="button" className="btn btn--quiet" onClick={logout}><LogOut size={14} /> {t('account.signOut')}</button>
            </article>
          </div>
          {!configured ? <AuthSetupNotice compact /> : null}
        </section>
      ) : null}

    </main>
  )
}
