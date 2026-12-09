import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Loader2, SlidersHorizontal, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useStreaming } from '../context/StreamingContext'
import { useAsync, useDebouncedValue } from '../hooks/useAsync'
import { usePageMeta } from '../hooks/usePageMeta'
import { getBrowseIndex, getManifest, normalize } from '../services/data'
import type { BrowseEntry, MediaType, SortKey } from '../types'
import { formatNumber, genreLabel, languageName } from '../i18n'
import { TitleCard } from '../components/title/TitleCard'
import { MovieGrid } from '../components/title/MovieGrid'
import styles from './Browse.module.css'

const PAGE_SIZE = 24
const SORTS: SortKey[] = ['popular', 'rating', 'newest', 'oldest', 'votes', 'title']
const RATINGS = [0, 6, 7, 8, 9]

function copyOf(params: URLSearchParams) {
  return new URLSearchParams(params.toString())
}

export default function Browse({ presetType }: { presetType?: 'all' | MediaType }) {
  const { t, lang } = useLanguage()
  const streaming = useStreaming()
  const [params, setParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const resultsRef = useRef<HTMLDivElement>(null)

  const type = (params.get('type') as MediaType | null) ?? presetType ?? 'all'
  const validType: 'all' | MediaType = ['movie', 'series', 'anime'].includes(type) ? (type as MediaType) : 'all'
  const genre = params.get('genre') ?? ''
  const language = params.get('language') ?? ''
  const country = params.get('country') ?? ''
  const year = params.get('year') ?? ''
  const minRating = Number(params.get('rating') ?? 0)
  const decade = params.get('decade') ?? ''
  const sort = (SORTS.includes(params.get('sort') as SortKey) ? params.get('sort') : 'popular') as SortKey
  const page = Math.max(1, Number(params.get('page') ?? 1))
  const q = params.get('q') ?? ''
  const watchableOnly = params.get('watchable') === '1'
  const publicDomainOnly = params.get('public_domain') === '1'
  const subtitleLanguage = params.get('subtitles') ?? ''
  const yearFrom = params.get('year_from') ?? ''
  const yearTo = params.get('year_to') ?? ''

  const [query, setQuery] = useState(q)
  const debounced = useDebouncedValue(query, 280)

  useEffect(() => {
    setQuery(q)
  }, [q])

  useEffect(() => {
    if (debounced === q) return
    const next = copyOf(params)
    if (debounced.trim()) next.set('q', debounced.trim())
    else next.delete('q')
    next.delete('page')
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  const { data, loading, error, retry } = useAsync(async () => {
    // Only verified titles can satisfy either filter, so never download the
    // 30 MB all-titles index just to throw away all but 26 rows.
    const indexType = watchableOnly || publicDomainOnly ? 'watchable' : validType
    const [manifest, index] = await Promise.all([getManifest(), getBrowseIndex(indexType)])
    return { manifest, index }
  }, [validType, watchableOnly, publicDomainOnly])

  const filtered = useMemo(() => {
    if (!data) return []
    const needle = normalize(q)
    const rating = Number.isFinite(minRating) ? minRating : 0
    const list = data.index.filter((entry) => {
      if (genre && !entry.genres.includes(genre)) return false
      if (language && entry.language !== language) return false
      if (country && entry.country !== country) return false
      if (year && String(entry.year ?? '') !== year) return false
      if (rating && (entry.rating ?? 0) < rating) return false
      if (decade) {
        const start = Number(decade)
        if (!entry.year || entry.year < start || entry.year > start + 9) return false
      }
      if (yearFrom && (!entry.year || entry.year < Number(yearFrom))) return false
      if (yearTo && (!entry.year || entry.year > Number(yearTo))) return false
      if (watchableOnly && !streaming.isWatchable(entry.id)) return false
      if (publicDomainOnly && !streaming.isWatchable(entry.id)) return false
      if (subtitleLanguage) {
        const playback = streaming.getTitlePlayback(entry.id)
        if (!playback?.subtitleLanguages.includes(subtitleLanguage)) return false
      }
      if (needle) {
        const haystack = normalize(
          [entry.title, entry.originalTitle, entry.year, entry.genres.join(' '), entry.credits ?? ''].filter(Boolean).join(' '),
        )
        if (!haystack.includes(needle)) return false
      }
      return true
    })
    const sorted = [...list]
    sorted.sort((a, b) => {
      switch (sort) {
        case 'rating':
          return (b.rating ?? 0) - (a.rating ?? 0) || (b.votes ?? 0) - (a.votes ?? 0)
        case 'newest':
          return (b.year ?? 0) - (a.year ?? 0) || (b.popularity ?? 0) - (a.popularity ?? 0)
        case 'oldest':
          return (a.year ?? 9999) - (b.year ?? 9999)
        case 'votes':
          return (b.votes ?? 0) - (a.votes ?? 0)
        case 'title':
          return a.title.localeCompare(b.title, lang === 'ar' ? 'ar' : 'en')
        default:
          return (b.popularity ?? 0) - (a.popularity ?? 0)
      }
    })
    return sorted
  }, [data, q, genre, language, country, year, minRating, decade, sort, lang, watchableOnly, publicDomainOnly, subtitleLanguage, yearFrom, yearTo, streaming])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const heading = q
    ? `${t('browse.searchLabel')} — “${q}”`
    : validType === 'movie'
      ? t('browse.movies.title')
      : validType === 'series'
        ? t('browse.tv.title')
        : validType === 'anime'
          ? t('browse.anime.title')
          : sort === 'popular' && !genre && !language && !country && !year && !decade
            ? t('browse.title')
            : t('browse.discover.title')
  const subtitle = validType === 'movie' ? t('browse.movies.subtitle') : validType === 'series' ? t('browse.tv.subtitle') : validType === 'anime' ? t('browse.anime.subtitle') : t('browse.subtitle')

  usePageMeta({ title: `${heading} — CINEMAX`, description: subtitle })

  const update = (key: string, value: string) => {
    const next = copyOf(params)
    if (!value || (key === 'rating' && value === '0') || (key === 'type' && value === 'all')) next.delete(key)
    else next.set(key, value)
    if (key !== 'page') next.delete('page')
    setParams(next)
  }

  const clear = () => {
    const next = new URLSearchParams()
    if (validType !== 'all') next.set('type', validType)
    setParams(next)
    setQuery('')
  }

  const toggleFlag = (key: string) => {
    const next = copyOf(params)
    if (next.get(key) === '1') next.delete(key)
    else next.set(key, '1')
    next.delete('page')
    setParams(next)
  }

  const subtitleOptions = streaming.catalog?.stats.subtitleLanguages ?? []

  const activeCount = [genre, language, country, year, minRating > 0 ? String(minRating) : '', decade, watchableOnly ? '1' : '', publicDomainOnly ? '1' : '', subtitleLanguage, yearFrom, yearTo].filter(Boolean).length

  const goPage = (nextPage: number) => {
    const next = copyOf(params)
    if (nextPage <= 1) next.delete('page')
    else next.set('page', String(nextPage))
    setParams(next)
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const genreOptions = data?.manifest.genres ?? []
  const languageOptions = useMemo(() => {
    if (!data) return []
    return data.manifest.languages.filter((item) => item.count > 1).slice(0, 60)
  }, [data])

  const countryOptions = useMemo(() => {
    if (!data) return []
    const counts = new Map<string, number>()
    for (const entry of data.index) {
      if (!entry.country) continue
      counts.set(entry.country, (counts.get(entry.country) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 70)
      .map(([name, count]) => ({ name, count }))
  }, [data])

  const yearOptions = useMemo(() => {
    if (!data) return []
    const counts = new Map<number, number>()
    for (const entry of data.index) {
      if (!entry.year) continue
      counts.set(entry.year, (counts.get(entry.year) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[0] - a[0])
  }, [data])

  const decades = useMemo(() => {
    const now = new Date().getFullYear()
    const end = Math.floor(now / 10) * 10
    return Array.from({ length: 13 }, (_, i) => end - i * 10)
  }, [])

  return (
    <div className={`page ${styles.page}`}>
      <header className={styles.masthead}>
        <div className={`container ${styles.mastheadInner}`}>
          <span className="eyebrow">{t('section.index')}</span>
          <h1 className={styles.title}>{heading}</h1>
          <p className={styles.subtitle}>{subtitle}</p>
          <div className={styles.tabs} role="tablist" aria-label={t('browse.typeFilter')}>
            {[
              { key: 'all', label: t('browse.allTypes') },
              { key: 'movie', label: t('nav.movies') },
              { key: 'series', label: t('nav.tv') },
              { key: 'anime', label: t('nav.anime') },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={validType === tab.key}
                className={`${styles.tab} ${validType === tab.key ? styles.tabActive : ''}`}
                onClick={() => update('type', tab.key === 'all' ? '' : tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className={`container ${styles.layout}`}>
        <aside className={`${styles.sidebar} ${filtersOpen ? styles.sidebarOpen : ''}`} aria-label={t('browse.filters')}>
          <div className={styles.sidebarHead}>
            <span className={styles.sidebarTitle}>{t('browse.filters')}</span>
            {activeCount ? (
              <button type="button" className={styles.clear} onClick={clear}>
                {t('browse.clear')}
              </button>
            ) : null}
          </div>

          <label className={styles.field}>
            <span>{t('browse.genreFilter')}</span>
            <select value={genre} onChange={(e) => update('genre', e.target.value)}>
              <option value="">{t('browse.allGenres')}</option>
              {genreOptions.map((item) => (
                <option key={item.name} value={item.name}>
                  {genreLabel(item.name, lang)} ({item.count})
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span>{t('browse.languageFilter')}</span>
            <select value={language} onChange={(e) => update('language', e.target.value)}>
              <option value="">{t('browse.allLanguages')}</option>
              {languageOptions.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name} ({item.count})
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span>{t('browse.countryFilter')}</span>
            <select aria-label={t('browse.countryFilter')} value={country} onChange={(e) => update('country', e.target.value)}>
              <option value="">{t('browse.allCountries')}</option>
              {countryOptions.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name} ({item.count})
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span>{t('browse.yearFilter')}</span>
            <select aria-label={t('browse.yearFilter')} value={year} onChange={(e) => update('year', e.target.value)}>
              <option value="">{t('browse.allYears')}</option>
              {yearOptions.map(([value, count]) => (
                <option key={value} value={value}>
                  {value} ({count})
                </option>
              ))}
            </select>
          </label>

          <div className={styles.toggleGroup}>
            <button
              type="button"
              className={`${styles.filterToggleChip} ${watchableOnly ? styles.filterToggleActive : ''}`}
              onClick={() => toggleFlag('watchable')}
              aria-pressed={watchableOnly}
              data-testid="filter-watchable"
            >
              {t('browse.watchableFilter')}
            </button>
            <button
              type="button"
              className={`${styles.filterToggleChip} ${publicDomainOnly ? styles.filterToggleActive : ''}`}
              onClick={() => toggleFlag('public_domain')}
              aria-pressed={publicDomainOnly}
            >
              {t('browse.publicDomainFilter')}
            </button>
          </div>

          <label className={styles.field}>
            <span>{t('browse.subtitleFilter')}</span>
            <select value={subtitleLanguage} onChange={(e) => update('subtitles', e.target.value)}>
              <option value="">{t('browse.allSubtitles')}</option>
              {subtitleOptions.map((code) => (
                <option key={code} value={code}>{languageName(code, lang)}</option>
              ))}
            </select>
          </label>

          <div className={styles.field}>
            <span>{t('browse.yearRange')}</span>
            <div className={styles.rangeFields}>
              <input inputMode="numeric" placeholder="1900" value={yearFrom} onChange={(e) => update('year_from', e.target.value.replace(/\D/g, '').slice(0, 4))} aria-label={t('browse.yearFrom')} />
              <span>—</span>
              <input inputMode="numeric" placeholder="2026" value={yearTo} onChange={(e) => update('year_to', e.target.value.replace(/\D/g, '').slice(0, 4))} aria-label={t('browse.yearTo')} />
            </div>
          </div>

          <label className={styles.field}>
            <span>{t('browse.ratingFilter')}</span>
            <select value={String(minRating)} onChange={(e) => update('rating', e.target.value)}>
              <option value="0">{t('browse.anyRating')}</option>
              {RATINGS.filter(Boolean).map((rating) => (
                <option key={rating} value={rating}>
                  {rating}.0 {t('browse.ratingPlus')}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span>{t('browse.eraFilter')}</span>
            <select value={decade} onChange={(e) => update('decade', e.target.value)}>
              <option value="">{t('browse.allDecades')}</option>
              {decades.map((start) => (
                <option key={start} value={start}>
                  {start}s
                </option>
              ))}
            </select>
          </label>

          <div className={styles.sidebarNote}>
            <p>{t('stats.noFabrication')}</p>
            <Link to="/about">{t('footer.method')}</Link>
          </div>

          <button type="button" className={`btn btn--quiet ${styles.mobileApply}`} onClick={() => setFiltersOpen(false)}>
            {t('common.apply')}
          </button>
        </aside>

        <div className={styles.main} ref={resultsRef}>
          <h2 className="sr-only">{t('browse.results')}</h2>
          <div className={styles.resultSummary}>
            <span>{formatNumber(filtered.length, lang)} {t('browse.results')}</span>
            {watchableOnly ? <strong>{t('player.watch')}</strong> : null}
          </div>
          <div className={styles.toolbar}>
            <label className={styles.searchBox}>
              <span className="sr-only">{t('browse.searchLabel')}</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('browse.search')}
                autoComplete="off"
              />
              {query ? (
                <button type="button" onClick={() => setQuery('')} aria-label={t('browse.clear')}>
                  <X size={15} />
                </button>
              ) : null}
            </label>

            <button type="button" className={styles.filterToggle} onClick={() => setFiltersOpen((v) => !v)}>
              <SlidersHorizontal size={15} />
              {t('browse.filtersToggle')}
              {activeCount ? <span className={styles.count}>{activeCount}</span> : null}
            </button>

            <label className={styles.sortBox}>
              <span className={styles.sortLabel}>{t('browse.sort')}</span>
              <select value={sort} onChange={(e) => update('sort', e.target.value)}>
                {SORTS.map((key) => (
                  <option key={key} value={key}>
                    {t(`browse.sort.${key}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className={styles.resultMeta}>
            <span>
              {loading ? t('common.loading') : `${filtered.length} ${filtered.length === 1 ? t('browse.result') : t('browse.results')}`}
            </span>
            {activeCount ? (
              <div className={styles.chips}>
                {genre ? (
                  <button type="button" className={styles.chip} onClick={() => update('genre', '')}>
                    {genreLabel(genre, lang)} <X size={11} />
                  </button>
                ) : null}
                {language ? (
                  <button type="button" className={styles.chip} onClick={() => update('language', '')}>
                    {languageName(language, lang)} <X size={11} />
                  </button>
                ) : null}
                {country ? (
                  <button type="button" className={styles.chip} onClick={() => update('country', '')}>
                    {country} <X size={11} />
                  </button>
                ) : null}
                {year ? (
                  <button type="button" className={styles.chip} onClick={() => update('year', '')}>
                    {year} <X size={11} />
                  </button>
                ) : null}
                {decade ? (
                  <button type="button" className={styles.chip} onClick={() => update('decade', '')}>
                    {decade}s <X size={11} />
                  </button>
                ) : null}
                {minRating > 0 ? (
                  <button type="button" className={styles.chip} onClick={() => update('rating', '0')}>
                    {minRating}.0+ <X size={11} />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {loading ? (
            <div className={styles.state} aria-live="polite">
              <Loader2 size={20} className={styles.spin} aria-hidden="true" />
              {t('browse.loading')}
            </div>
          ) : error ? (
            <div className={styles.errorState}>
              <h2>{t('browse.error.title')}</h2>
              <p>{t('browse.error.body')}</p>
              <button type="button" className="btn btn--primary" onClick={retry}>
                {t('browse.retry')}
              </button>
            </div>
          ) : pageItems.length === 0 ? (
            <div className={styles.empty}>
              <h2>{t('browse.empty.title')}</h2>
              <p>{t('browse.empty.body')}</p>
              <button type="button" className="btn btn--quiet" onClick={clear}>
                {t('browse.clear')}
              </button>
            </div>
          ) : (
            <>
              <MovieGrid>
                {pageItems.map((item: BrowseEntry) => (
                  <TitleCard key={item.id} item={item} />
                ))}
              </MovieGrid>

              {totalPages > 1 ? (
                <nav className={styles.pagination} aria-label={t('browse.results')}>
                  <button type="button" className="icon-btn" onClick={() => goPage(currentPage - 1)} disabled={currentPage === 1} aria-label={t('browse.prev')}>
                    <ChevronLeft size={17} />
                  </button>
                  <span className={styles.pageInfo}>
                    {currentPage} {t('common.of')} {totalPages}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => goPage(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    aria-label={t('browse.next')}
                  >
                    <ChevronRight size={17} />
                  </button>
                </nav>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
