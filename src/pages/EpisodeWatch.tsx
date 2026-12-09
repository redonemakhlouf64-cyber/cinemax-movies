import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BadgeCheck,
  Captions,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe2,
  ShieldAlert,
  ShieldCheck,
  Tv,
} from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { usePlayback } from '../context/PlaybackContext'
import { useStreaming } from '../context/StreamingContext'
import { useAsync } from '../hooks/useAsync'
import { useNexStream } from '../hooks/useNexStream'
import { usePageMeta } from '../hooks/usePageMeta'
import { getEpisodes, getTitle } from '../services/data'
import { getEpisodeSources } from '../services/episodeSources'
import {
  episodeLabel,
  episodeWatchPath,
  getAdjacentEpisodes,
  locateEpisode,
  missingEpisodeFields,
} from '../services/playback/episode-navigation'
import { resolveExternalTarget } from '../services/providers/nexstream/availability'
import { formatRating, genreLabel, languageName } from '../i18n'
import { VideoPlayer } from '../components/player/VideoPlayer'
import { ExternalPlayer } from '../components/player/ExternalPlayer'
import { SmartImage } from '../components/ui/SmartImage'
import styles from './Watch.module.css'

function parseNum(value: string | undefined): number | null {
  if (value == null || !/^\d+$/.test(value)) return null
  const n = Number(value)
  return Number.isSafeInteger(n) ? n : null
}

export default function Watch() {
  const { id = '', season: seasonParam, episode: episodeSegment } = useParams()
  const { t, lang } = useLanguage()
  const { data: title, loading, error, retry } = useAsync(() => getTitle(id), [id])
  const {
    data: episodesData,
    loading: episodesLoading,
  } = useAsync(
    () => (title && title.type !== 'movie' ? getEpisodes(id) : Promise.resolve(null)),
    [id, title?.type],
  )
  const { resolve, loading: streamingLoading } = useStreaming()
  const nexStream = useNexStream()
  const { markViewed } = usePlayback()

  const requestedSeason = parseNum(seasonParam)
  const requestedEpisodeNumber = parseNum(episodeSegment)
  const isEpisodeRoute = requestedSeason !== null && Boolean(episodeSegment)

  const selected = useMemo(() => {
    if (!isEpisodeRoute || requestedSeason === null) return null
    return locateEpisode(episodesData?.seasons, {
      season: requestedSeason,
      episodeId: requestedEpisodeNumber === null ? episodeSegment : null,
      episodeNumber: requestedEpisodeNumber,
    })
  }, [episodesData, isEpisodeRoute, requestedSeason, requestedEpisodeNumber, episodeSegment])

  const { previous, next } = useMemo(
    () => getAdjacentEpisodes(episodesData?.seasons, selected),
    [episodesData, selected],
  )

  const { data: episodeSources } = useAsync(
    () =>
      title && selected
        ? getEpisodeSources(title.id, selected.episode.id)
        : Promise.resolve([]),
    [title?.id, selected?.episode.id],
  )

  const resolved = useMemo(() => resolve(id), [resolve, id])
  const titleSources = resolved?.sources ?? []

  // Provider episodes are 1-based; season 0 specials and unnumbered episodes
  // remain metadata-only rather than being given an invented provider episode.
  const externalTarget = useMemo(
    () =>
      selected && selected.season > 0 && typeof selected.episode.number === 'number' && selected.episode.number > 0
        ? resolveExternalTarget(nexStream.config, title ?? null, nexStream.idMap, selected.season, selected.episode.number)
        : null,
    [nexStream.config, nexStream.idMap, selected, title],
  )

  const selectedLabel = selected ? episodeLabel(selected.episode, selected.season) : ''
  const selectedNumberLabel = selected
    ? typeof selected.episode.number === 'number'
      ? String(selected.episode.number)
      : t('episode.numberUnavailable')
    : ''

  useEffect(() => {
    if (title) markViewed(title.id)
  }, [title, markViewed])

  usePageMeta({
    title: title
      ? selected
        ? `Watch ${title.title} ${selectedLabel} — CINEMAX`
        : `Watch ${title.title} — CINEMAX`
      : 'Watch — CINEMAX',
    description: title?.overview?.slice(0, 180) || 'CINEMAX internal playback',
    noindex: true,
  })

  const waitingForProvider = Boolean(selected) && !(episodeSources?.length) && nexStream.status === 'loading'

  if (loading || streamingLoading || (isEpisodeRoute && episodesLoading) || waitingForProvider) {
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

  if (isEpisodeRoute && !selected && !episodesLoading && episodesData) {
    return (
      <div className="container page" style={{ paddingTop: 160 }}>
        <div className="error-panel" data-testid="episode-not-found">
          <h1>{t('episode.notFoundTitle')}</h1>
          <p>{t('episode.notFoundBody')}</p>
          <Link to={`/title/${title.id}`} className="btn btn--gold">{t('episode.browseEpisodes')}</Link>
        </div>
      </div>
    )
  }

  const sources = isEpisodeRoute ? (episodeSources ?? []) : titleSources
  const primary = sources[0]
  const playbackMode = sources.length ? 'internal' : externalTarget ? 'external' : 'none'
  const subtitles = primary?.subtitles ?? []
  const backdrop = title.backdrop || title.poster
  const gaps = selected ? missingEpisodeFields(selected.episode) : []

  return (
    <div className={`page ${styles.page}`}>
      <div className="container">
        <Link to={`/title/${title.id}`} className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" /> {t('details.back')}
        </Link>

        <div className={styles.head}>
          <div>
            <span className="eyebrow">
              CINEMAX · {isEpisodeRoute ? t('episode.details') : t('player.watchInside')}
            </span>
            <h1 className={styles.title}>{title.title}</h1>
            {selected ? (
              <p className={styles.episodeCode} data-testid="episode-code">
                {selectedLabel}
                {selected.episode.title ? ` · ${selected.episode.title}` : ''}
              </p>
            ) : null}
            <div className={styles.meta}>
              {title.year ? <span>{title.year}</span> : null}
              {!selected && title.runtime ? <span><Clock size={13} aria-hidden="true" /> {title.runtime} min</span> : null}
              {selected?.episode.runtime ? <span><Clock size={13} aria-hidden="true" /> {selected.episode.runtime} min</span> : null}
              {selected?.episode.year ? <span>{selected.episode.year}</span> : null}
              {!selected ? title.genres.slice(0, 3).map((genre) => <span key={genre}>{genreLabel(genre, lang)}</span>) : null}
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

        {selected ? (
          <nav className={styles.episodeNav} data-testid="episode-nav" aria-label={t('episode.details')}>
            {previous ? (
              <Link
                className={styles.episodeNavBtn}
                to={episodeWatchPath(title.id, previous)}
                data-testid="episode-prev"
                aria-label={`${t('episode.previous')}: ${episodeLabel(previous.episode, previous.season)}`}
              >
                <ChevronLeft size={15} aria-hidden="true" /> {t('episode.previous')}
              </Link>
            ) : (
              <span className={styles.episodeNavDisabled} data-testid="episode-prev-disabled">
                <ChevronLeft size={15} aria-hidden="true" /> {t('episode.previous')}
              </span>
            )}
            <span className={styles.episodeNavLabel} data-testid="episode-nav-label">
              {selectedLabel}
            </span>
            {next ? (
              <Link
                className={styles.episodeNavBtn}
                to={episodeWatchPath(title.id, next)}
                data-testid="episode-next"
                aria-label={`${t('episode.next')}: ${episodeLabel(next.episode, next.season)}`}
              >
                {t('episode.next')} <ChevronRight size={15} aria-hidden="true" />
              </Link>
            ) : (
              <span className={styles.episodeNavDisabled} data-testid="episode-next-disabled">
                {t('episode.next')} <ChevronRight size={15} aria-hidden="true" />
              </span>
            )}
          </nav>
        ) : null}

        {playbackMode === 'internal' ? (
          <VideoPlayer
            title={title}
            sources={sources}
            initialSourceId={primary?.id}
            {...(selected
              ? {
                  episode: {
                    id: selected.episode.id,
                    label: selectedLabel,
                    ...(title.type !== 'movie' ? { seasonNumber: selected.season } : {}),
                    ...(typeof selected.episode.number === 'number' ? { episodeNumber: selected.episode.number } : {}),
                    ...(selected.episode.title ? { title: selected.episode.title } : {}),
                  },
                }
              : {})}
          />
        ) : playbackMode === 'external' && externalTarget ? (
          <>
            <ExternalPlayer target={externalTarget} titleName={title.title} episodeLabel={selectedLabel} />
            <div className={`${styles.notice} ${styles.externalNotice}`} data-testid="episode-external-disclosure">
              <ShieldAlert size={18} aria-hidden="true" />
              <div>
                <strong>{t('player.externalSourceTitle')}</strong>
                <p>{t('player.externalDisclosure')}</p>
              </div>
            </div>
          </>
        ) : (
          <div className={styles.episodeUnavailable} data-testid="episode-unavailable">
            <div className={styles.episodeUnavailableMedia}>
              {backdrop ? (
                <SmartImage
                  src={backdrop}
                  alt={selected?.episode.title || title.title}
                  ratio="16 / 9"
                  sizes="100vw"
                />
              ) : (
                <div className={styles.episodeUnavailablePoster} />
              )}
            </div>
            <div className={styles.episodeUnavailableBody}>
              <span className="eyebrow"><Tv size={13} aria-hidden="true" /> {t('episode.metadataOnly')}</span>
              <h2>{selected ? t('episode.metadataOnlyTitle') : t('player.unavailable')}</h2>
              <p>{selected ? t('episode.metadataOnlyBody') : t('player.unavailableBody')}</p>
              {!selected && title.type !== 'movie' ? (
                <Link to={`/title/${title.id}`} className="btn btn--gold">
                  {t('episode.browseEpisodes')}
                </Link>
              ) : null}
              <div className={styles.availabilityTags}>
                <span className="chip">{t('player.internalOnly')}</span>
                <span className="chip">{t('player.noEmbed')}</span>
              </div>
            </div>
          </div>
        )}

        {selected ? (
          <section className={styles.details} data-testid="episode-details" aria-label={t('episode.details')}>
            <div className={styles.detailCard}>
              <span className={styles.detailLabel}>{t('episode.seasonEpisode')}</span>
              <p className={styles.detailValue}>
                {selected.season === 0 ? t('episode.seasonSpecials') : `${t('player.season')} ${selected.season}`}
                {' · '}
                {typeof selected.episode.number === 'number'
                  ? `${t('episode.numberLabel')} ${selectedNumberLabel}`
                  : t('episode.numberUnavailable')}
              </p>
            </div>
            <div className={styles.detailCard}>
              <span className={styles.detailLabel}>{t('episode.year')}</span>
              <p className={styles.detailValue}>{selected.episode.year ?? '—'}</p>
            </div>
            <div className={styles.detailCard}>
              <span className={styles.detailLabel}>{t('episode.runtime')}</span>
              <p className={styles.detailValue}>
                {selected.episode.runtime ? `${selected.episode.runtime} min` : '—'}
              </p>
            </div>
            <div className={styles.detailCard}>
              <span className={styles.detailLabel}>{t('episode.rating')}</span>
              <p className={styles.detailValue}>
                {selected.episode.rating ? formatRating(selected.episode.rating) : '—'}
              </p>
            </div>
            <div className={`${styles.detailCard} ${styles.detailCardWide}`} data-testid="episode-metadata-gaps">
              <span className={styles.detailLabel}>{t('episode.metadataOnly')}</span>
              <p className={styles.detailValue}>
                {gaps.length ? t('episode.metadataGaps', { fields: gaps.join(', ') }) : '—'}
              </p>
              <p className={styles.detailValue}>{t('episode.artworkUnavailable')}</p>
            </div>
          </section>
        ) : null}

        <div className={styles.details}>
          <div className={styles.detailCard}>
            <span className={styles.detailLabel}>{t('player.howItWorks')}</span>
            <p className={styles.detailValue}>{t('player.howItWorksBody')}</p>
          </div>
          <div className={styles.detailCard}>
            <span className={styles.detailLabel}>{t('player.sourceQuality')}</span>
            <p className={styles.detailValue}>
              {primary ? `${primary.providerName} · ${primary.quality} · ${primary.mimeType}` : t('player.noVerifiedSource')}
            </p>
          </div>
          <div className={styles.detailCard}>
            <span className={styles.detailLabel}>{t('player.availableSubtitles')}</span>
            <p className={styles.detailValue}>
              {subtitles.length ? subtitles.map((track) => track.label).join(' · ') : t('player.noSubtitles')}
            </p>
          </div>
        </div>

        {primary ? (
          <div className={styles.license} data-testid="source-license">
            <ShieldCheck size={16} aria-hidden="true" />
            <div>
              <strong>{t('player.license')}</strong>
              <p>
                {primary.license} · {primary.rightsHolder}. {primary.attribution}{' '}
                <a href={primary.licenseUrl} target="_blank" rel="noreferrer noopener">
                  {t('player.licenseLink')} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </p>
            </div>
          </div>
        ) : null}

        {!sources.length && !selected ? (
          <div className={styles.unavailable}>
            <div className={styles.unavailableBadge}><Captions size={18} aria-hidden="true" /></div>
            <h2>{t('player.unavailable')}</h2>
            <p>{t('player.unavailableBody')}</p>
            <div className={styles.availabilityTags}>
              <span className="chip">{t('player.internalOnly')}</span>
              <span className="chip">{t('player.noEmbed')}</span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
