import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Loader2, Search, X } from 'lucide-react'
import { useSearch } from '../../context/SearchContext'
import { useLanguage } from '../../context/LanguageContext'
import { useStreaming } from '../../context/StreamingContext'
import { useDebouncedValue } from '../../hooks/useAsync'
import { formatRating, genreLabel, languageName } from '../../i18n'
import {
  getPeopleSearchManifest,
  getPeopleSearchShard,
  getSearchManifest,
  getSearchShard,
  searchPeople,
  searchTitles,
  shardKeys,
} from '../../services/data'
import type { PersonIndexEntry, SearchEntry } from '../../types'
import type { ShardManifest } from '../../services/data'
import styles from './SearchModal.module.css'

const quick = [
  { label: 'Drama', to: '/browse?genre=Drama' },
  { label: 'Anime', to: '/browse?type=anime' },
  { label: 'Science Fiction', to: '/browse?genre=Science%20Fiction' },
  { label: '2024', to: '/browse?decade=2020' },
  { label: 'Top rated', to: '/browse?sort=rating' },
  { label: 'Watch inside CINEMAX', to: '/browse?watchable=1' },
  { label: 'Public domain', to: '/browse?public_domain=1' },
  { label: 'Subtitled', to: '/browse?subtitles=ar' },
]

export function SearchModal() {
  const { open, closeSearch } = useSearch()
  const { t, lang } = useLanguage()
  const { isWatchable } = useStreaming()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query, 220)
  const [index, setIndex] = useState<SearchEntry[] | null>(null)
  const [people, setPeople] = useState<PersonIndexEntry[] | null>(null)
  const [searchManifest, setSearchManifest] = useState<ShardManifest | null>(null)
  const [peopleManifest, setPeopleManifest] = useState<ShardManifest | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setError(false)
    setIndex(null)
    setPeople(null)
    setLoading(true)
    Promise.all([getSearchManifest(), getPeopleSearchManifest()])
      .then(([titles, peopleIndex]) => {
        setSearchManifest(titles)
        setPeopleManifest(peopleIndex)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
    document.body.style.overflow = 'hidden'
    window.setTimeout(() => inputRef.current?.focus(), 40)
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const needle = debounced.trim()
    if (!needle) {
      setIndex(null)
      setPeople(null)
      setLoading(false)
      return
    }
    if (!searchManifest && !peopleManifest) {
      setLoading(true)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(false)
    const keys = shardKeys(needle)
    const titleKeys = keys.filter((key) => searchManifest?.shards.some((shard) => shard.key === key))
    const personKeys = keys.filter((key) => peopleManifest?.shards.some((shard) => shard.key === key))

    Promise.all([
      Promise.all(titleKeys.map((key) => getSearchShard(key))),
      Promise.all(personKeys.map((key) => getPeopleSearchShard(key))),
    ])
      .then(([titleGroups, personGroups]) => {
        if (cancelled) return
        const titles = new Map<string, SearchEntry>()
        for (const entry of titleGroups.flat()) titles.set(entry.i, entry)
        const credits = new Map<string, PersonIndexEntry>()
        for (const entry of personGroups.flat()) credits.set(entry.id, entry)
        setIndex([...titles.values()])
        setPeople([...credits.values()])
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, debounced, searchManifest, peopleManifest])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSearch()
      if (event.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])',
        )
        if (!focusable.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, closeSearch])

  const titleResults = useMemo(
    () => (index && debounced ? searchTitles(index, debounced, 6) : []),
    [index, debounced],
  )
  const peopleResults = useMemo(
    () => (people && debounced ? searchPeople(people, debounced, 3) : []),
    [people, debounced],
  )

  if (!open) return null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!query.trim()) return
    closeSearch()
    navigate(`/browse?q=${encodeURIComponent(query.trim())}`)
  }

  return (
    <div className={styles.overlay} role="presentation" onMouseDown={(e) => e.target === e.currentTarget && closeSearch()}>
      <div className={styles.panel} ref={panelRef} role="dialog" aria-modal="true" aria-label={t('search.title')}>
        <form className={styles.form} onSubmit={submit}>
          <Search size={20} className={styles.formIcon} aria-hidden="true" />
          <label htmlFor="global-search" className="sr-only">
            {t('search.title')}
          </label>
          <input
            id="global-search"
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('search.placeholder')}
            className={styles.input}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className={styles.close} onClick={closeSearch} aria-label={t('search.close')}>
            <X size={18} />
          </button>
        </form>

        <div className={styles.body}>
          {!query.trim() ? (
            <div className={styles.quick}>
              <p className={styles.label}>{t('search.quick')}</p>
              <div className={styles.quickList}>
                {quick.map((item) => (
                  <Link key={item.label} to={item.to} className="pill" onClick={closeSearch}>
                    {item.label}
                  </Link>
                ))}
              </div>
              <p className={styles.hint}>{t('search.hint')}</p>
            </div>
          ) : loading ? (
            <p className={styles.state}>
              <Loader2 size={16} className={styles.spin} aria-hidden="true" />
              {t('search.loading')}
            </p>
          ) : error ? (
            <p className={styles.state}>{t('search.error')}</p>
          ) : titleResults.length === 0 && peopleResults.length === 0 ? (
            <p className={styles.state}>{t('search.noResults')}</p>
          ) : (
            <>
              {titleResults.length ? (
                <div className={styles.group}>
                  <p className={styles.label}>{t('search.titles')}</p>
                  <ul>
                    {titleResults.map((entry) => (
                      <li key={entry.i}>
                        <Link to={`/title/${entry.i}`} className={styles.result} onClick={closeSearch}>
                          <span className={styles.thumb}>
                            {entry.p ? (
                              <img
                                src={entry.p}
                                alt=""
                                loading="eager"
                                decoding="async"
                                onError={(event) => {
                                  event.currentTarget.style.display = 'none'
                                }}
                              />
                            ) : null}
                          </span>
                          <span className={styles.resultText}>
                            <span className={styles.resultTitle}>{entry.t}</span>
                            <span className={styles.resultMeta}>
                              {[
                                t(`card.${entry.ty}`),
                                entry.y,
                                entry.g?.[0] ? genreLabel(entry.g[0], lang) : '',
                                entry.l ? languageName(entry.l, lang) : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </span>
                          <span className={styles.resultRight}>
                            {entry.r ? <span className={styles.resultRating}>{formatRating(entry.r)}</span> : null}
                            {isWatchable(entry.i) ? <span className={styles.watchBadge}>{t('player.watchNow')}</span> : null}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {peopleResults.length ? (
                <div className={styles.group}>
                  <p className={styles.label}>{t('search.people')}</p>
                  <ul>
                    {peopleResults.map((person) => (
                      <li key={person.id}>
                        <Link to={`/person/${person.id}`} className={styles.result} onClick={closeSearch}>
                          <span className={`${styles.thumb} ${styles.avatar}`}>
                            {person.img ? (
                              <img
                                src={person.img}
                                alt=""
                                loading="eager"
                                decoding="async"
                                onError={(event) => {
                                  event.currentTarget.style.display = 'none'
                                }}
                              />
                            ) : null}
                          </span>
                          <span className={styles.resultText}>
                            <span className={styles.resultTitle}>{person.name}</span>
                            <span className={styles.resultMeta}>
                              {[person.dept, `${person.count} ${t('details.roles')}`].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <button
                type="button"
                className={styles.all}
                onClick={() => {
                  closeSearch()
                  navigate(`/browse?q=${encodeURIComponent(query.trim())}`)
                }}
              >
                {t('search.viewAll')}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
