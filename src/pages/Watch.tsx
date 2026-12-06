import { useEffect, useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, BadgeCheck, Captions, Clock, ExternalLink, Lock, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { usePlayback } from '../context/PlaybackContext'
import { useStreaming } from '../context/StreamingContext'
import { GoogleSignInButton } from '../components/auth/GoogleSignIn'
import { useAsync } from '../hooks/useAsync'
import { usePageMeta } from '../hooks/usePageMeta'
import { getTitle } from '../services/data'
import { formatRating, genreLabel, languageName } from '../i18n'
import { VideoPlayer } from '../components/player/VideoPlayer'
import styles from './Watch.module.css'

export default function Watch() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const { t, lang } = useLanguage()
  const { data: title, loading, error, retry } = useAsync(() => getTitle(id), [id])
  const { resolve, loading: streamingLoading } = useStreaming()
  const { markViewed } = usePlayback()
  const { user, loading: authLoading, configured, requiresAuthForPlayback } = useAuth()
  const resolved = useMemo(() => resolve(id), [resolve, id])
  const initialSource = params.get('source') ?? undefined

  // When this build is connected to Supabase, playback is gated behind a real
  // signed-in session. Unconfigured builds keep verified public-domain
  // playback available so the catalogue is not a dead end.
  const needsAuth =
    !authLoading &&
    configured &&
    requiresAuthForPlayback &&
    !user &&
    Boolean(resolved?.sources?.length)

  useEffect(() => {
    if (title && !authLoading && !needsAuth) {
      markViewed(title.id)
      document.title = `${title.title} — Watch — CINEMAX`
    }
  }, [title, markViewed, authLoading, needsAuth])

  usePageMeta({
    title: title ? `Watch ${title.title} — CINEMAX` : 'Watch — CINEMAX',
    description: title?.overview?.slice(0, 180) ?? 'CINEMAX internal playback',
    noindex: true,
  })

  if (loading || streamingLoading || authLoading) {
    return (
      <div className={`container page ${styles.page}`}>
        <div className={`${styles.playerSkeleton} skeleton`} />
        <div className="skeleton" style={{ width: '42%', height: 38, marginTop: 28 }} />
        <div className="skeleton" style={{ width: '72%', height: 18, marginTop: 16 }} />
      </div>
    )
  }

  if (error || !title) {
    return (
      <div className="container page" style={{ paddingTop: 160 }}>
        <div className="error-panel">
          <h1>{t('browse.error.title')}</h1>
          <p>{t('browse.error.body')}</p>
          <button type="button" className="btn btn--gold" onClick={retry}>{t('browse.retry')}</button>
        </div>
      </div>
    )
  }

  if (needsAuth) {
    return (
      <div className={`page ${styles.page}`}>
        <div className="container">
          <Link to={`/title/${title.id}`} className={styles.back}>
            <ArrowLeft size={15} aria-hidden="true" /> {t('details.back')}
          </Link>
          <div className={styles.gate} data-testid="watch-auth-required">
            <span className={styles.gateMark} aria-hidden="true">
              <Lock size={22} />
            </span>
            <span className="eyebrow">CINEMAX · {t('player.watchInside')}</span>
            <h1>{t('auth.playbackGateTitle')}</h1>
            <p>{t('auth.playbackGateBody')}</p>
            <GoogleSignInButton returnTo={`/watch/${title.id}`} />
            <Link to={`/title/${title.id}`} className="btn btn--quiet">
              {t('details.back')}
            </Link>
            <p className={styles.gateNote}>{t('auth.browseOpen')}</p>
          </div>
        </div>
      </div>
    )
  }

  const sources = resolved?.sources ?? []
  const primary = sources[0]
  const subtitles = primary?.subtitles ?? []

  return (
    <div className={`page ${styles.page}`}>
      <div className="container">
        <Link to={`/title/${title.id}`} className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" /> {t('details.back')}
        </Link>

        <div className={styles.head}>
          <div>
            <span className="eyebrow">CINEMAX · {t('player.watchInside')}</span>
            <h1 className={styles.title}>{title.title}</h1>
            <div className={styles.meta}>
              {title.year ? <span>{title.year}</span> : null}
              {title.runtime ? <span><Clock size={13} /> {title.runtime} min</span> : null}
              {title.genres.slice(0, 3).map((genre) => <span key={genre}>{genreLabel(genre, lang)}</span>)}
              {title.language ? <span>{languageName(title.language, lang)}</span> : null}
              {title.rating ? <span className={styles.rating}>{formatRating(title.rating)}</span> : null}
            </div>
          </div>
          <div className={styles.verified}>
            <BadgeCheck size={16} aria-hidden="true" />
            <span>{t('player.verifiedSource')}</span>
          </div>
        </div>

        {sources.length ? (
          <>
            <VideoPlayer title={title} sources={sources} initialSourceId={initialSource} />
            <div className={styles.underPlayer}>
              <div className={styles.sourceCard}>
                <span className="eyebrow">{t('player.source')}</span>
                <h2>{primary?.providerName}</h2>
                <p>{primary?.attribution}</p>
                <dl>
                  <div><dt>{t('player.license')}</dt><dd>{primary?.license}</dd></div>
                  <div><dt>{t('player.jurisdiction')}</dt><dd>{primary?.jurisdiction}</dd></div>
                  <div><dt>{t('player.verified')}</dt><dd>{primary?.evidence.checkedAt ? new Date(primary.evidence.checkedAt).toLocaleDateString(lang === 'ar' ? 'ar' : 'en') : '—'}</dd></div>
                  <div><dt>{t('player.subtitles')}</dt><dd>{subtitles.length ? `${subtitles.length} ${t('player.languages')}` : t('player.noSubtitles')}</dd></div>
                </dl>
                {primary?.licenseUrl ? (
                  <a href={primary.licenseUrl} target="_blank" rel="noreferrer noopener" className={styles.evidenceLink}>
                    {t('player.licenseEvidence')} <ExternalLink size={12} aria-hidden="true" />
                  </a>
                ) : null}
              </div>
              <div className={styles.notice}>
                <ShieldCheck size={18} aria-hidden="true" />
                <div>
                  <strong>{t('player.insideOnly')}</strong>
                  <p>{t('player.insideOnlyBody')}</p>
                </div>
              </div>
              {subtitles.length ? (
                <div className={styles.subtitleList}>
                  <span className="eyebrow"><Captions size={13} /> {t('player.subtitles')}</span>
                  <div>{subtitles.map((track) => <span key={track.id} lang={track.language}>{track.label}</span>)}</div>
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <div className={styles.unavailable} data-testid="internal-unavailable">
            <div className={styles.unavailableMark}>CINEMAX</div>
            <h2>{t('player.unavailableTitle')}</h2>
            <p>{t('player.unavailableBody')}</p>
            <Link to={`/title/${title.id}`} className="btn btn--quiet">{t('details.back')}</Link>
          </div>
        )}
      </div>
    </div>
  )
}
