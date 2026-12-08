import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useAsync, useDebouncedValue } from '../hooks/useAsync'
import { usePageMeta } from '../hooks/usePageMeta'
import { getPeopleIndex, normalize } from '../services/data'
import { PersonCard } from '../components/person/PersonCard'
import styles from './People.module.css'

const PAGE_SIZE = 24
type Sort = 'popular' | 'name' | 'credits'

export default function People() {
  const { t } = useLanguage()
  usePageMeta({ title: t('seo.people'), description: t('browse.people.subtitle') })
  const { data, loading, error, retry } = useAsync(() => getPeopleIndex(), [])
  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query, 220)
  const [sort, setSort] = useState<Sort>('popular')
  const [page, setPage] = useState(1)

  useEffect(() => {
    setPage(1)
  }, [debounced, sort])

  const filtered = useMemo(() => {
    if (!data) return []
    const needle = normalize(debounced)
    const list = needle ? data.filter((person) => normalize(person.name).includes(needle)) : data
    const sorted = [...list]
    sorted.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'credits') return b.count - a.count
      return (b.pop ?? 0) - (a.pop ?? 0)
    })
    return sorted
  }, [data, debounced, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const items = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div className={`page ${styles.page}`}>
      <header className={styles.masthead}>
        <div className="container">
          <span className="eyebrow">{t('section.people.eyebrow')}</span>
          <h1 className={styles.title}>{t('browse.people.title')}</h1>
          <p className={styles.subtitle}>{t('browse.people.subtitle')}</p>
          <div className={styles.toolbar}>
            <label className={styles.searchBox}>
              <span className="sr-only">{t('browse.searchLabel')}</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('browse.peopleHint')}
                autoComplete="off"
              />
              {query ? (
                <button type="button" onClick={() => setQuery('')} aria-label={t('browse.clear')}>
                  <X size={15} />
                </button>
              ) : null}
            </label>
            <label className={styles.sortBox}>
              <span>{t('browse.sort')}</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
                <option value="popular">{t('browse.sort.popular')}</option>
                <option value="credits">{t('browse.sort.votes')}</option>
                <option value="name">{t('browse.sort.title')}</option>
              </select>
            </label>
          </div>
        </div>
      </header>

      <div className={`container ${styles.body}`}>
        <div className={styles.resultMeta}>
          {loading ? t('common.loading') : `${filtered.length} ${t('browse.results')}`}
        </div>

        {loading ? (
          <div className={styles.state}>
            <Loader2 size={20} className={styles.spin} aria-hidden="true" />
            {t('browse.loading')}
          </div>
        ) : error ? (
          <div className={styles.stateBox}>
            <h2>{t('browse.error.title')}</h2>
            <p>{t('browse.error.body')}</p>
            <button type="button" className="btn btn--primary" onClick={retry}>
              {t('browse.retry')}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className={styles.stateBox}>
            <h2>{t('browse.empty.title')}</h2>
            <p>{t('browse.empty.people')}</p>
          </div>
        ) : (
          <>
            <div className={styles.grid}>
              {items.map((person) => (
                <PersonCard key={person.id} person={person} />
              ))}
            </div>
            {totalPages > 1 ? (
              <nav className={styles.pagination} aria-label={t('browse.results')}>
                <button type="button" className="icon-btn" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} aria-label={t('browse.prev')}>
                  <ChevronLeft size={17} />
                </button>
                <span>
                  {page} {t('common.of')} {totalPages}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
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
  )
}
