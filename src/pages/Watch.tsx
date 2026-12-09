import { useEffect, useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  BadgeCheck,
  Captions,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe2,
  ListVideo,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { usePlayback } from '../context/PlaybackContext'
import { useStreaming } from '../context/StreamingContext'
import { useAsync } from '../hooks/useAsync'
import { useNexStream } from '../hooks/useNexStream'
import { usePageMeta } from '../hooks/usePageMeta'
import { getEpisodes, getTitle } from '../services/data'
import { resolveExternalTarget } from '../services/providers/nexstream/availability'
import { resolveTitleTmdbId } from '../services/providers/tmdb/id-map'
import { formatRating, genreLabel, languageName } from '../i18n'
import { VideoPlayer } from '../components/player/VideoPlayer'
import { ExternalPlayer } from '../components/player/ExternalPlayer'
import styles from './Watch.module.css'

function episodeLabel(season: number, episode: number, title: string): string {
  return `S${season} E${String(episode).padStart(2, '0')} · ${title}`
}

export default function Watch() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const { t, lang } = useLanguage()
  const { data: title, loading, error, retry } = useAsync(() => getTitle(id), [id])
  const { resolve, loading: streamingLoading } = useStreaming()
  const nexStream = useNexStream()
  const { data: episodeData, loading: episodeLoading } = useAsync(
    () => (title && title.type !== 'movie' ? getEpisodes(title.id) : Promise.resolve(null)),
    [title?.id, title?.type],
  )
  const { markViewed } = usePlayback()
  const resolved = useMemo(() => resolve(id), [resolve, id])
  const initialSource = params.get('source') ?? undefined
  const isSeries = Boolean(title && title.type !== 'movie')

  const requestedSeasonParam = params.get('season')
  const requestedEpisodeParam = params.get('episode')
  const requestedSeason = requestedSeasonParam === null ? null : Number(requestedSeasonParam)
  const requestedEpisode = requestedEpisodeParam === null ? null : Number(requestedEpisodeParam)

  // Provider episodes are 1-based. Season 0 holds specials/TV films and is
  // intentionally not offered through the external embed route.
  const seasons = useMemo(() => (episodeData?.seasons ?? []).filter((season) => season.season > 0), [episodeData])
  const activeSeason = useMemo(() => {
    if (requestedSeasonParam !== null) {
      return seasons.find((season) => season.season === requestedSeason) ?? null
    }
    return seasons[0] ?? null
  }, [requestedSeason, requestedSeasonParam, seasons])
  const playableEpisodes = useMemo(
    () => (activeSeason?.episodes ?? []).filter((episode) => Number.isSafeInteger(episode.number) && (episode.number ?? 0) > 0),
    [activeSeason],
  )
  const activeEpisode = useMemo(() => {
    if (!isSeries) return null
    if (requestedEpisodeParam !== null) {
      return playableEpisodes.find((episode) => episode.number === requestedEpisode) ?? null
    }
    return playableEpisodes[0] ?? null
  }, [isSeries, playableEpisodes, requestedEpisode, requestedEpisodeParam])
  const seriesTmdbId = title && isSeries ? resolveTitleTmdbId(title, nexStream.idMap) : null

  const externalTarget = useMemo(
    () => resolveExternalTarget(nexStream.config, title, nexStream.idMap, activeSeason?.season, activeEpisode?.number ?? undefined),
    [activeEpisode?.number, activeSeason?.season, nexStream.config, nexStream.idMap, title],
  )
  const sources = resolved?.sources ?? []
  const primary = sources[0]
  const subtitles = primary?.subtitles ?? []
  const playbackMode = sources.length ? 'internal' : externalTarget ? 'external' : 'none'
  const waitingForProvider = !sources.length && nexStream.status === 'loading'
  const waitingForEpisodes = !sources.length && isSeries && episodeLoading

  useEffect(() => {
    if (title) {
      markViewed(title.id)
      document.title = `${title.title} — Watch — CINEMAX`
    }
  }, [title, markViewed])

  usePageMeta({
    title: title ? `Watch ${title.title} — CINEMAX` : 'Watch — CINEMAX',
    description: title?.overview?.slice(0, 180) ?? 'CINEMAX playback',
    noindex: true,
  })

  if (loading || streamingLoading || waitingForProvider || waitingForEpisodes) {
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
          <button type="button" className="btn btn--primary" onClick={retry}>{t('browse.retry')}</button>
        </div>
      </div>
    )
  }

  const episodeText = activeSeason && activeEpisode
    ? episodeLabel(activeSeason.season, activeEpisode.number ?? 1, activeEpisode.title)
    : undefined
  const activeEpisodeIndex = activeEpisode
    ? playableEpisodes.findIndex((episode) => episode.id === activeEpisode.id)
    : -1
  const previousEpisode = activeEpisodeIndex > 0 ? playableEpisodes[activeEpisodeIndex - 1] : null
  const nextEpisode = activeEpisodeIndex >= 0 && activeEpisodeIndex < playableEpisodes.length - 1
    ? playableEpisodes[activeEpisodeIndex + 1]
    : null
  const canNavigateEpisodes = isSeries && Boolean(seriesTmdbId) && nexStream.status === 'ready'
  const episodeReason = !seriesTmdbId
    ? t('player.externalMissingId')
    : nexStream.status === 'unconfigured'
      ? t('player.externalNotConfiguredBody')
      : t('player.unavailableBody')

  return (
    <div className={`page ${styles.page}`}>
      <div className="container">
        <Link to={`/title/${title.id}`} className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" /> {t('details.back')}
        </Link>

        <div className={styles.head}>
          <div>
            <span className="eyebrow">
              CINEMAX · {playbackMode === 'external' ? t('player.externalSourceTitle') : t('player.watchInside')}
            </span>
            <h1 className={styles.title}>{title.title}</h1>
            {episodeText ? <p className={styles.episodeHeading} data-testid="watch-episode-heading">{episodeText}</p> : null}
            <div className={styles.meta}>
              {title.year ? <span>{title.year}</span> : null}
              {title.runtime ? <span><Clock size={13} /> {title.runtime} min</span> : null}
              {title.genres.slice(0, 3).map((genre) => <span key={genre}>{genreLabel(genre, lang)}</span>)}
              {title.language ? <span>{languageName(title.language, lang)}</span> : null}
              {title.rating ? <span className={styles.rating}>{formatRating(title.rating)}</span> : null}
            </div>
          </div>
          {playbackMode !== 'none' ? (
            <div className={styles.verified}>
              {playbackMode === 'internal' ? <BadgeCheck size={16} aria-hidden="true" /> : <Globe2 size={16} aria-hidden="true" />}
              <span>{playbackMode === 'internal' ? t('player.verifiedSource') : t('player.externalBadge')}</span>
            </div>
          ) : null}
        </div>

        {playbackMode === 'internal' ? (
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
        ) : playbackMode === 'external' && externalTarget ? (
          <>
            <ExternalPlayer target={externalTarget} titleName={title.title} episodeLabel={episodeText} />
            <div className={styles.underPlayer}>
              <div className={styles.sourceCard}>
                <span className="eyebrow">{t('player.externalSourceTitle')}</span>
                <h2>{externalTarget.providerName}</h2>
                <p>{t('player.externalSourceBody')}</p>
                <dl>
                  <div><dt>{t('player.externalProvider')}</dt><dd>{externalTarget.providerName}</dd></div>
                  <div><dt>TMDB</dt><dd>{externalTarget.tmdbId}</dd></div>
                  {externalTarget.mediaType === 'tv' ? (
                    <div><dt>{t('player.season')} / {t('player.episode')}</dt><dd>{externalTarget.season} / {externalTarget.episode}</dd></div>
                  ) : null}
                  <div><dt>{t('player.externalStatus')}</dt><dd>{t('player.externalStatus')}</dd></div>
                </dl>
                <a href="https://api.codespecters.com/api" target="_blank" rel="noreferrer noopener" className={styles.evidenceLink}>
                  {t('player.externalInfo')} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
              <div className={`${styles.notice} ${styles.externalNotice}`}>
                <ShieldAlert size={18} aria-hidden="true" />
                <div>
                  <strong>{t('player.externalSourceTitle')}</strong>
                  <p>{t('player.externalDisclosure')}</p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className={styles.unavailable} data-testid="internal-unavailable">
            <div className={styles.unavailableMark}>CINEMAX</div>
            <h2>{t('player.unavailableTitle')}</h2>
            <p>{isSeries ? episodeReason : t('player.unavailableBody')}</p>
            <Link to={`/title/${title.id}`} className="btn btn--quiet">{t('details.back')}</Link>
          </div>
        )}

        {canNavigateEpisodes && activeSeason ? (
          <section className={styles.episodeSection} data-testid="watch-episode-navigation">
            <div className={styles.episodeSectionHead}>
              <div>
                <span className="eyebrow"><ListVideo size={13} /> {t('player.episodes')}</span>
                <h2>{t('player.season')} {activeSeason.season}</h2>
              </div>
              <div className={styles.seasonTabs} role="tablist" aria-label={t('player.selectSeason')}>
                {seasons.map((season) => {
                  const first = season.episodes.find((episode) => Number.isSafeInteger(episode.number) && (episode.number ?? 0) > 0)
                  if (!first) return null
                  return (
                    <Link
                      key={season.season}
                      role="tab"
                      aria-selected={season.season === activeSeason.season}
                      className={`${styles.seasonTab} ${season.season === activeSeason.season ? styles.seasonTabActive : ''}`}
                      to={`/watch/${title.id}/season/${season.season}/episode/${first.number}`}
                    >
                      {season.season === 0 ? t('player.episodes') : `${t('player.season')} ${season.season}`}
                    </Link>
                  )
                })}
              </div>
            </div>

            <div className={styles.episodePager}>
              {previousEpisode ? (
                <Link className={styles.pagerLink} to={`/watch/${title.id}/season/${activeSeason.season}/episode/${previousEpisode.number}`}>
                  <ChevronLeft size={14} aria-hidden="true" />
                  {t('player.episode')} {previousEpisode.number}
                </Link>
              ) : <span />}
              {nextEpisode ? (
                <Link className={styles.pagerLink} to={`/watch/${title.id}/season/${activeSeason.season}/episode/${nextEpisode.number}`}>
                  {t('player.episode')} {nextEpisode.number}
                  <ChevronRight size={14} aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            <ol className={styles.episodeList}>
              {playableEpisodes.map((episode) => (
                <li key={episode.id}>
                  <Link
                    to={`/watch/${title.id}/season/${activeSeason.season}/episode/${episode.number}`}
                    className={`${styles.episodeRow} ${episode.number === activeEpisode?.number ? styles.episodeRowActive : ''}`}
                    aria-current={episode.number === activeEpisode?.number ? 'true' : undefined}
                  >
                    <span className={styles.episodeNumber}>E{String(episode.number).padStart(2, '0')}</span>
                    <span className={styles.episodeTitle}>{episode.title}</span>
                    <span className={styles.episodeMeta}>
                      {episode.year ? <span>{episode.year}</span> : null}
                      {episode.runtime ? <span>{episode.runtime} min</span> : null}
                    </span>
                    <span className={styles.episodeBadge}>{t('player.externalBadge')}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ) : isSeries && !seriesTmdbId && nexStream.status !== 'loading' ? (
          <p className={styles.episodeNotice} data-testid="episode-navigation-unavailable">
            <ShieldAlert size={13} aria-hidden="true" /> {t('player.externalMissingId')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
