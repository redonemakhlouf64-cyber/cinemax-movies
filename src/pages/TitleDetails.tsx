import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  Captions,
  Heart,
  Check,
  Clock,
  ExternalLink,
  Film,
  Globe2,
  Layers,
  Lock,
  Play,
  Search,
  Share2,
  ShieldCheck,
  Star,
  Tv,
} from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useWatchlist } from '../context/WatchlistContext'
import { useStreaming } from '../context/StreamingContext'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { useNexStream } from '../hooks/useNexStream'
import { usePageMeta } from '../hooks/usePageMeta'
import { getEpisodes, getTitle } from '../services/data'
import { resolveTitleTmdbId, isExternalPlaybackEligible } from '../services/providers/tmdb/id-map'
import { loadTitleExtras, providerLogoUrl } from '../services/providers/title-extras'
import { formatDate, formatNumber, formatRating, genreLabel, languageName } from '../i18n'
import { SmartImage } from '../components/ui/SmartImage'
import { TitleCard } from '../components/title/TitleCard'
import { MovieGrid } from '../components/title/MovieGrid'
import { RatingWidget } from '../components/title/RatingWidget'
import { SignInModal } from '../components/auth/SignInModal'
import styles from './TitleDetails.module.css'

const REGION_LABELS: Record<string, { en: string; ar: string }> = {
  US: { en: 'United States', ar: 'الولايات المتحدة' },
  GB: { en: 'United Kingdom', ar: 'المملكة المتحدة' },
  EG: { en: 'Egypt', ar: 'مصر' },
  SA: { en: 'Saudi Arabia', ar: 'السعودية' },
  AE: { en: 'United Arab Emirates', ar: 'الإمارات' },
}

function regionLabel(code: string, lang: 'en' | 'ar'): string {
  return REGION_LABELS[code]?.[lang] ?? code
}

export default function TitleDetails() {
  const { id = '' } = useParams()
  const { t, lang } = useLanguage()
  const { has, hasFavorite, toggle, toggleFavorite } = useWatchlist()
  const { resolve } = useStreaming()
  const { user } = useAuth()
  const [signInOpen, setSignInOpen] = useState(false)
  const navigate = useNavigate()
  const { data: item, loading, error, retry } = useAsync(() => getTitle(id), [id])
  const { data: episodeData } = useAsync(
    () => (item && item.type !== 'movie' ? getEpisodes(item.id) : Promise.resolve(null)),
    [item?.id, item?.type],
  )
  const resolved = useMemo(() => (item ? resolve(item.id) : null), [item, resolve])
  const nexStream = useNexStream()
  const { data: extras } = useAsync(
    () => (item ? loadTitleExtras(item) : Promise.resolve(null)),
    [item?.id, item?.type],
  )
  const [season, setSeason] = useState(1)
  const [episodeQuery, setEpisodeQuery] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (episodeData?.seasons?.length) setSeason(episodeData.seasons[0].season)
  }, [episodeData])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    setCopied(false)
  }, [id])

  usePageMeta({
    title: item ? `${item.title}${item.year ? ` (${item.year})` : ''} — CINEMAX` : 'CINEMAX',
    description: item?.overview?.slice(0, 180) ?? item?.tagline,
    image: item?.backdrop ?? item?.poster,
    type: item?.type === 'movie' ? 'video.movie' : 'video.tv_show',
    noindex: !item && !loading,
    jsonLd: item
      ? {
          '@context': 'https://schema.org',
          '@type': item.type === 'movie' ? 'Movie' : 'TVSeries',
          name: item.title,
          alternateName: item.originalTitle,
          description: item.overview,
          image: item.poster,
          datePublished: item.releaseDate,
          genre: item.genres,
          aggregateRating: item.rating
            ? { '@type': 'AggregateRating', ratingValue: item.rating, ratingCount: item.votes ?? 1, bestRating: 10 }
            : undefined,
          director: item.directors.map((d) => ({ '@type': 'Person', name: d.name })),
          actor: item.cast.slice(0, 8).map((c) => ({ '@type': 'Person', name: c.name })),
        }
      : null,
  })

  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({ title: item?.title, url })
      } else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2200)
      }
    } catch {
      /* user cancelled */
    }
  }

  if (loading) {
    return (
      <div className={styles.loading}>
        <div className={`${styles.loadingBackdrop} skeleton`} />
        <div className="container">
          <div className={styles.loadingGrid}>
            <div className={`${styles.loadingPoster} skeleton`} />
            <div className={styles.loadingCopy}>
              <div className="skeleton" style={{ width: '35%', height: 14 }} />
              <div className="skeleton" style={{ width: '85%', height: 62, marginTop: 22 }} />
              <div className="skeleton" style={{ width: '55%', height: 18, marginTop: 18 }} />
              <div className="skeleton" style={{ width: '100%', height: 90, marginTop: 32 }} />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="container page" style={{ paddingTop: 180 }}>
        <div className="error-panel">
          <h2>{t('browse.error.title')}</h2>
          <p>{t('browse.error.body')}</p>
          <button type="button" className="btn btn--primary" onClick={retry}>
            {t('browse.retry')}
          </button>
        </div>
      </div>
    )
  }

  if (!item) {
    return (
      <div className="container page" style={{ paddingTop: 180 }}>
        <div className="error-panel">
          <span className="eyebrow">{t('notfound.eyebrow')}</span>
          <h2 style={{ marginTop: 18 }}>{t('details.notFound.title')}</h2>
          <p>{t('details.notFound.body')}</p>
          <Link to="/browse" className="btn btn--primary">
            {t('details.back')}
          </Link>
        </div>
      </div>
    )
  }

  const isSeries = item.type !== 'movie'
  const internalWatchable = Boolean(resolved?.sources.length)
  const tmdbId = resolveTitleTmdbId(item, nexStream.idMap)
  const externalEligible = nexStream.status === 'ready' && Boolean(tmdbId) && isExternalPlaybackEligible(item)
  const firstExternalEpisode = isSeries
    ? episodeData?.seasons
        .filter((entry) => entry.season > 0)
        .map((entry) => {
          const episode = entry.episodes.find((candidate) => Number.isSafeInteger(candidate.number) && (candidate.number ?? 0) > 0)
          return episode ? { season: entry.season, episode } : null
        })
        .find((entry) => entry !== null) ?? null
    : null
  const externalMovie = externalEligible && !isSeries
  const externalSeries = externalEligible && isSeries && Boolean(firstExternalEpisode)
  const canWatch = internalWatchable || externalMovie || externalSeries
  const watchHref = internalWatchable
    ? `/watch/${item.id}`
    : externalSeries && firstExternalEpisode
      ? `/watch/${item.id}?season=${firstExternalEpisode.season}&episode=${firstExternalEpisode.episode.number}`
      : `/watch/${item.id}`
  const activeSeason = episodeData?.seasons.find((entry) => entry.season === season) ?? episodeData?.seasons[0]
  const episodeNeedle = episodeQuery.trim().toLowerCase()
  const visibleEpisodes = activeSeason?.episodes.filter((episode) => {
    if (!episodeNeedle) return true
    const number = episode.number === null ? '' : `e${String(episode.number).padStart(2, '0')} episode ${episode.number}`
    return episode.title.toLowerCase().includes(episodeNeedle) || number.includes(episodeNeedle)
  }) ?? []
  const ratingSource =
    item.provenance.source === 'cinemax-tv-data'
      ? 'IMDb'
      : item.provenance.source === 'cinemax-anime-data'
        ? 'AniList'
        : 'TMDB'
  const typeLabel = t(`card.${item.type}`)
  const crew = [
    ...(item.directors ?? []),
    ...(item.writers ?? []),
    ...(item.producers ?? []),
  ].filter((person, index, list) => list.findIndex((entry) => (entry.id ?? entry.name) === (person.id ?? person.name)) === index)
  const runtime = item.runtime
    ? item.runtime >= 60
      ? `${Math.floor(item.runtime / 60)} ${t('common.hours')} ${item.runtime % 60} ${t('common.min')}`
      : `${item.runtime} ${t('details.minutes')}`
    : ''
  const trailer = extras?.trailer ?? null
  const watch = extras?.watch ?? null
  const watchRegion = watch ? regionLabel(watch.region, lang) : ''

  return (
    <div className={`page ${styles.page}`}>
      <div className={styles.hero}>
        <div className={styles.backdrop}>
          <SmartImage src={item.backdrop ?? item.poster} alt="" sizes="100vw" loading="eager" />
        </div>
        <div className={styles.heroVeil} aria-hidden="true" />
        <div className={`container ${styles.heroInner}`}>
          <Link to="/browse" className={styles.back}>
            <ArrowLeft size={15} aria-hidden="true" />
            {t('details.back')}
          </Link>

          <div className={styles.heroGrid}>
            <div className={styles.posterCol}>
              <div className={styles.poster}>
                <SmartImage src={item.poster} alt={`${item.title} poster`} sizes="(max-width: 800px) 40vw, 300px" loading="eager" />
              </div>
            </div>

            <div className={styles.copyCol}>
              <div className={styles.typeRow}>
                <span className="pill">{typeLabel}</span>
                {item.safety === 'SAFE' ? (
                  <span className={styles.safe}>
                    <ShieldCheck size={12} aria-hidden="true" />
                    {t('card.safe')}
                  </span>
                ) : null}
                {item.status ? <span className={styles.status}>{item.status}</span> : null}
                {canWatch ? (
                  <span className={styles.watchableBadge}>
                    {internalWatchable ? <BadgeCheck size={12} aria-hidden="true" /> : <Globe2 size={12} aria-hidden="true" />}{' '}
                    {internalWatchable ? t('player.available') : t('player.externalAvailable')}
                  </span>
                ) : null}
              </div>

              <h1 className={styles.title} dir="auto">
                {item.title}
              </h1>
              {item.originalTitle && item.originalTitle !== item.title ? (
                <p className={styles.original} dir="auto">
                  {item.originalTitle}
                </p>
              ) : null}
              {item.tagline ? <p className={styles.tagline}>“{item.tagline}”</p> : null}

              <div className={styles.meta}>
                {item.year ? <span>{item.year}</span> : null}
                {runtime ? (
                  <span>
                    <Clock size={13} aria-hidden="true" />
                    {runtime}
                  </span>
                ) : null}
                {isSeries && item.seasons ? (
                  <span>
                    <Layers size={13} aria-hidden="true" />
                    {item.seasons} {t('details.seasons')}
                  </span>
                ) : null}
                {isSeries && item.episodes ? (
                  <span>
                    <Tv size={13} aria-hidden="true" />
                    {item.episodes} {t('details.episodes')}
                  </span>
                ) : null}
                {item.language ? <span>{languageName(item.language, lang)}</span> : null}
              </div>

              <div className={styles.genres}>
                {item.genres.map((genre) => (
                  <Link key={genre} to={`/browse?genre=${encodeURIComponent(genre)}`} className="pill">
                    {genreLabel(genre, lang)}
                  </Link>
                ))}
              </div>

              <div className={styles.ratingRow}>
                <div className={styles.ratingBlock}>
                  <Star size={18} fill="currentColor" aria-hidden="true" />
                  <span className={styles.ratingValue}>{formatRating(item.rating)}</span>
                  <span className={styles.ratingLabel}>
                    {t('details.ratingOutOf')}
                    {item.votes ? ` · ${formatNumber(item.votes, lang)} ${t('details.votes')}` : ''}
                  </span>
                  <span className={styles.ratingSource}>
                    {t('details.source')}: {ratingSource}
                  </span>
                </div>
                <div className={styles.actions}>
                  {canWatch ? (
                    <Link
                      to={watchHref}
                      className={`btn btn--primary ${styles.watchNow}`}
                      data-testid={internalWatchable ? 'watch-now' : 'external-watch-now'}
                      onClick={(event) => {
                        // Browsing is open to everyone; only the act of
                        // watching asks for an account.
                        if (user) return
                        event.preventDefault()
                        setSignInOpen(true)
                      }}
                    >
                      <Play size={15} fill="currentColor" aria-hidden="true" />
                      {internalWatchable ? t('player.watchNow') : t('player.externalWatch')}
                    </Link>
                  ) : (
                    <span className={styles.unavailableButton} data-testid="playback-unavailable">
                      <Lock size={13} aria-hidden="true" />
                      {t('player.notAvailable')}
                    </span>
                  )}
                  {trailer ? (
                    <a
                      href={trailer.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="btn btn--quiet"
                      data-testid="watch-trailer"
                      title={trailer.source === 'TMDB' ? t('details.trailerViaTmdb') : t('details.trailerViaAniList')}
                    >
                      <Play size={14} aria-hidden="true" />
                      {t('details.trailer')}
                    </a>
                  ) : null}
                  <button
                    type="button"
                    className={`btn ${has(item.id) ? 'btn--primary' : 'btn--quiet'}`}
                    onClick={() => toggle(item)}
                    aria-pressed={has(item.id)}
                  >
                    <Bookmark size={15} fill={has(item.id) ? 'currentColor' : 'none'} aria-hidden="true" />
                    {has(item.id) ? t('watchlist.saved') : t('watchlist.add')}
                  </button>
                  <button
                    type="button"
                    className={`btn ${hasFavorite(item.id) ? 'btn--primary' : 'btn--quiet'}`}
                    onClick={() => toggleFavorite(item)}
                    aria-pressed={hasFavorite(item.id)}
                  >
                    <Heart size={15} fill={hasFavorite(item.id) ? 'currentColor' : 'none'} aria-hidden="true" />
                    {hasFavorite(item.id) ? t('favorites.saved') : t('favorites.add')}
                  </button>
                  <button type="button" className="btn btn--quiet" onClick={share}>
                    {copied ? <Check size={15} aria-hidden="true" /> : <Share2 size={15} aria-hidden="true" />}
                    {copied ? t('details.copied') : t('details.share')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={`container ${styles.body}`}>
        <div className={styles.main}>
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>{t('details.overview')}</h2>
            {item.overview ? (
              <p className={styles.overview} dir="auto">{item.overview}</p>
            ) : (
              <p className={`${styles.overview} ${styles.muted}`}>{t('details.noOverview')}</p>
            )}
          </section>

          <RatingWidget titleId={item.id} title={item.title} />

          {item.cast.length ? (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{t('details.cast')}</h2>
              <div className={styles.castGrid}>
                {item.cast.slice(0, 12).map((person, index) => {
                  const content = (
                    <>
                      <span className={styles.castPortrait}>
                        <SmartImage
                          src={person.image}
                          alt={person.name}
                          ratio="1 / 1"
                          fallback={`${import.meta.env.BASE_URL}images/avatar-placeholder.svg`}
                          sizes="72px"
                          tmdbWidths={false}
                        />
                      </span>
                      <span className={styles.castText}>
                        <span className={styles.castName}>{person.name}</span>
                        {person.character ? <span className={styles.castRole}>{person.character}</span> : null}
                      </span>
                    </>
                  )
                  return person.id ? (
                    <Link key={`${person.name}-${index}`} to={`/person/${person.id}`} className={styles.castItem}>
                      {content}
                    </Link>
                  ) : (
                    <div key={`${person.name}-${index}`} className={styles.castItem}>
                      {content}
                    </div>
                  )
                })}
              </div>
            </section>
          ) : (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{t('details.cast')}</h2>
              <p className={styles.muted}>{t('details.noCast')}</p>
            </section>
          )}

          {crew.length ? (
            <section className={styles.section}>
              <div className={styles.sectionHead}>
                <div>
                  <span className="eyebrow">{t('details.crewEyebrow')}</span>
                  <h2 className={styles.sectionTitle}>{t('details.crew')}</h2>
                </div>
              </div>
              <div className={styles.castGrid}>
                {crew.slice(0, 12).map((person, index) => {
                  const content = (
                    <>
                      <span className={styles.castPortrait}>
                        <SmartImage
                          src={person.image}
                          alt={person.name}
                          ratio="1 / 1"
                          fallback={`${import.meta.env.BASE_URL}images/avatar-placeholder.svg`}
                          sizes="72px"
                          tmdbWidths={false}
                        />
                      </span>
                      <span className={styles.castText}>
                        <span className={styles.castName}>{person.name}</span>
                        <span className={styles.castRole}>
                          {item.directors.some((entry) => entry.name === person.name)
                            ? t('details.director')
                            : item.writers?.some((entry) => entry.name === person.name)
                              ? t('details.writers')
                              : t('details.producer')}
                        </span>
                      </span>
                    </>
                  )
                  return person.id ? (
                    <Link key={`${person.name}-${index}`} to={`/person/${person.id}`} className={styles.castItem}>
                      {content}
                    </Link>
                  ) : (
                    <div key={`${person.name}-${index}`} className={styles.castItem}>
                      {content}
                    </div>
                  )
                })}
              </div>
            </section>
          ) : null}

          {isSeries ? (
            <section className={styles.section} data-testid="series-episodes">
              <div className={styles.sectionHead}>
                <div>
                  <span className="eyebrow">{t('details.episodesTitle')}</span>
                  <h2 className={styles.sectionTitle}>{t('player.episodes')}</h2>
                </div>
                {episodeData?.seasons.length ? (
                  <div className={styles.seasonTabs} role="tablist" aria-label={t('player.selectSeason')}>
                    {episodeData.seasons.map((entry) => (
                      <button
                        key={entry.season}
                        type="button"
                        role="tab"
                        aria-selected={activeSeason?.season === entry.season}
                        className={`${styles.seasonTab} ${activeSeason?.season === entry.season ? styles.seasonTabActive : ''}`}
                        onClick={() => setSeason(entry.season)}
                        data-testid="season-tab"
                      >
                        {entry.season === 0 ? t('player.episodes') : `${t('player.season')} ${entry.season}`}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              {activeSeason ? (
                <>
                  <label className={styles.episodeSearch}>
                    <Search size={14} aria-hidden="true" />
                    <input
                      type="search"
                      value={episodeQuery}
                      onChange={(event) => setEpisodeQuery(event.target.value)}
                      placeholder={t('player.searchEpisodes')}
                      aria-label={t('player.searchEpisodes')}
                      data-testid="episode-search"
                    />
                    <span>{visibleEpisodes.length} / {activeSeason.episodes.length}</span>
                  </label>
                  <p className={styles.episodeNotice}>
                    {externalSeries ? <Globe2 size={13} aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />}
                    {externalSeries ? t('player.externalSourceBody') : t('player.allEpisodesUnavailable')}
                  </p>
                  <ol className={styles.episodes} data-testid="episode-list">
                    {visibleEpisodes.map((episode) => (
                      <li key={episode.id} data-testid="episode-row">
                        <span className={styles.episodeNumber}>
                          {episode.number ? `E${String(episode.number).padStart(2, '0')}` : '—'}
                        </span>
                        <span className={styles.episodeTitle}>{episode.title}</span>
                        <span className={styles.episodeMeta}>
                          {episode.year ? <span>{episode.year}</span> : null}
                          {episode.runtime ? <span>{episode.runtime} min</span> : null}
                          {episode.rating ? <span className={styles.episodeRating}>{formatRating(episode.rating)}</span> : null}
                        </span>
                        {externalSeries && activeSeason.season > 0 && Number.isSafeInteger(episode.number) && (episode.number ?? 0) > 0 ? (
                          <Link
                            to={`/watch/${item.id}?season=${activeSeason.season}&episode=${episode.number}`}
                            className={styles.episodeExternalLink}
                            data-testid="episode-watch"
                          >
                            <Globe2 size={12} aria-hidden="true" />
                            <span>{t('player.externalWatch')}</span>
                          </Link>
                        ) : (
                          <span className={styles.episodeUnavailable} title={t('player.episodeUnavailable')}>
                            <Lock size={12} aria-hidden="true" />
                            <span>{t('player.notAvailable')}</span>
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                  {!visibleEpisodes.length ? <p className={styles.episodeNotice}>{t('player.noEpisodeMatches')}</p> : null}
                </>
              ) : (
                <p className={`${styles.muted} ${styles.episodeNotice}`}>{t('player.missingEpisodes')}</p>
              )}
            </section>
          ) : null}

          {item.similar?.length ? (
            <section className={styles.section}>
              <div className={styles.sectionHead}>
                <div>
                  <span className="eyebrow">{t('details.similarEyebrow')}</span>
                  <h2 className={styles.sectionTitle}>{t('details.similar')}</h2>
                </div>
              </div>
              <MovieGrid>
                {item.similar.map((similar) => (
                  <TitleCard key={similar.id} item={similar} size="compact" />
                ))}
              </MovieGrid>
            </section>
          ) : null}
        </div>

        <aside className={styles.sidebar}>
          <div className={`${styles.availabilityCard} ${canWatch ? styles.availabilityYes : ''}`} data-testid="playback-status">
            <span className="eyebrow">{t('player.source')}</span>
            {canWatch ? (
              <>
                <h3>
                  {internalWatchable ? <BadgeCheck size={16} aria-hidden="true" /> : <Globe2 size={16} aria-hidden="true" />}{' '}
                  {internalWatchable ? t('player.available') : t('player.externalAvailable')}
                </h3>
                <p>
                  {internalWatchable
                    ? `${resolved?.sources[0]?.providerName} · ${resolved?.sources[0]?.license}`
                    : t('player.externalSourceBody')}
                </p>
                <p className={styles.availabilityMeta}>
                  {internalWatchable && resolved?.sources[0]?.subtitles.length ? (
                    <span><Captions size={12} aria-hidden="true" /> {resolved.sources[0].subtitles.length} {t('player.languages')}</span>
                  ) : null}
                  {internalWatchable ? <span>{resolved?.sources[0]?.jurisdiction}</span> : <span>{t('player.externalStatus')}</span>}
                </p>
                <Link to={watchHref} className="btn btn--primary">{t('player.watch')}</Link>
              </>
            ) : (
              <>
                <h3><Lock size={15} aria-hidden="true" /> {t('player.notAvailable')}</h3>
                <p>{isSeries && !tmdbId ? t('player.externalMissingId') : t('player.unavailableBody')}</p>
              </>
            )}
          </div>
          {watch ? (
            <div className={`${styles.infoCard} ${styles.watchCard}`} data-testid="watch-providers">
              <h2 className={styles.infoTitle}>{t('details.whereToWatch')}</h2>
              <p className={styles.watchRegion}>{watchRegion}</p>
              <div className={styles.watchGroups}>
                {watch.groups.map((group) => (
                  <div key={group.key} className={styles.watchGroup}>
                    <span className={styles.watchGroupLabel}>{t(`details.watch.${group.key}`)}</span>
                    <div className={styles.providerChips}>
                      {group.providers.map((provider) => {
                        const logo = providerLogoUrl(provider.logoPath)
                        return (
                          <span key={provider.id} className={styles.providerChip} title={provider.name}>
                            {logo ? <img src={logo} alt="" width={20} height={20} loading="lazy" /> : null}
                            <span>{provider.name}</span>
                          </span>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
              {watch.link ? (
                <a href={watch.link} target="_blank" rel="noreferrer noopener" className={styles.watchLink}>
                  {t('details.availabilityOnTmdb')} <ExternalLink size={11} aria-hidden="true" />
                </a>
              ) : null}
              <p className={styles.watchAttribution}>{t('details.availabilityAttribution')}</p>
            </div>
          ) : null}
          <div className={styles.infoCard}>
            <h2 className={styles.infoTitle}>{t('details.details')}</h2>
            <dl className={styles.infoList}>
              {item.releaseDate ? (
                <div>
                  <dt>{t('details.release')}</dt>
                  <dd>{formatDate(item.releaseDate, lang)}</dd>
                </div>
              ) : null}
              {item.originalTitle ? (
                <div>
                  <dt>{t('details.originalTitle')}</dt>
                  <dd dir="auto">{item.originalTitle}</dd>
                </div>
              ) : null}
              {item.directors.length ? (
                <div>
                  <dt>{item.directors.length > 1 ? t('details.directors') : t('details.director')}</dt>
                  <dd>
                    {item.directors.map((director, index) =>
                      director.id ? (
                        <span key={director.id}>
                          <Link to={`/person/${director.id}`}>{director.name}</Link>
                          {index < item.directors.length - 1 ? ', ' : ''}
                        </span>
                      ) : (
                        <span key={`${director.name}-${index}`}>
                          {director.name}
                          {index < item.directors.length - 1 ? ', ' : ''}
                        </span>
                      ),
                    )}
                  </dd>
                </div>
              ) : null}
              {item.writers?.length ? (
                <div>
                  <dt>{t('details.writers')}</dt>
                  <dd>
                    {item.writers.map((writer, index) =>
                      writer.id ? (
                        <span key={writer.id}>
                          <Link to={`/person/${writer.id}`}>{writer.name}</Link>
                          {index < (item.writers?.length ?? 0) - 1 ? ', ' : ''}
                        </span>
                      ) : (
                        <span key={`${writer.name}-${index}`}>
                          {writer.name}
                          {index < (item.writers?.length ?? 0) - 1 ? ', ' : ''}
                        </span>
                      ),
                    )}
                  </dd>
                </div>
              ) : null}
              {item.producers?.length ? (
                <div>
                  <dt>{t('details.producer')}</dt>
                  <dd>
                    {item.producers.map((producer, index) =>
                      producer.id ? (
                        <span key={producer.id}>
                          <Link to={`/person/${producer.id}`}>{producer.name}</Link>
                          {index < (item.producers?.length ?? 0) - 1 ? ', ' : ''}
                        </span>
                      ) : (
                        <span key={`${producer.name}-${index}`}>
                          {producer.name}
                          {index < (item.producers?.length ?? 0) - 1 ? ', ' : ''}
                        </span>
                      ),
                    )}
                  </dd>
                </div>
              ) : null}
              {item.language ? (
                <div>
                  <dt>{t('details.language')}</dt>
                  <dd>{languageName(item.language, lang)}</dd>
                </div>
              ) : null}
              {item.countries?.length ? (
                <div>
                  <dt>{t('details.countries')}</dt>
                  <dd>{item.countries.join(', ')}</dd>
                </div>
              ) : null}
              {item.studios?.length ? (
                <div>
                  <dt>{t('details.studios')}</dt>
                  <dd>{item.studios.slice(0, 3).join(', ')}</dd>
                </div>
              ) : null}
              {item.contentRating ? (
                <div>
                  <dt>{t('details.safety')}</dt>
                  <dd>{item.contentRating}</dd>
                </div>
              ) : null}
              {item.animeFormat ? (
                <div>
                  <dt>{t('details.animeFormat')}</dt>
                  <dd>{item.animeFormat}</dd>
                </div>
              ) : null}
            </dl>
          </div>

          {item.safety === 'SAFE' ? (
            <div className={styles.safeCard}>
              <ShieldCheck size={17} aria-hidden="true" />
              <p>{t('details.safety.safe')}</p>
            </div>
          ) : null}

          <div className={styles.sourceCard}>
            <h3>{t('details.attribution')}</h3>
            <p>
              <a href={item.provenance.sourceUrl} target="_blank" rel="noreferrer noopener">
                {item.provenance.sourceName}
                <ArrowUpRight size={11} aria-hidden="true" />
              </a>
            </p>
            <p className={styles.license}>{item.provenance.license}</p>
            <p className={styles.dataNote}>{t('details.dataNote')}</p>
          </div>

          <div className={styles.typeIcon} aria-hidden="true">
            {item.type === 'movie' ? <Film size={30} /> : <Tv size={30} />}
            <span>{typeLabel}</span>
          </div>
        </aside>
      </div>

      <SignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        actionLabel={t('player.watchNow')}
        onSignedIn={() => {
          setSignInOpen(false)
          // Return the visitor to the exact title they asked for rather than
          // dropping them on the homepage.
          navigate(watchHref)
        }}
      />
    </div>
  )
}
