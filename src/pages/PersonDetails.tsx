import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, Clapperboard, Users } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useAsync } from '../hooks/useAsync'
import { usePageMeta } from '../hooks/usePageMeta'
import { getPerson, getTitle } from '../services/data'
import { SmartImage } from '../components/ui/SmartImage'
import styles from './PersonDetails.module.css'

export default function PersonDetails() {
  const { id = '' } = useParams()
  const { t } = useLanguage()
  const { data: person, loading, error, retry } = useAsync(() => getPerson(id), [id])
  const [showAll, setShowAll] = useState(false)
  const [related, setRelated] = useState<{ id: string; name: string; image?: string; count: number }[]>([])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    setShowAll(false)
  }, [id])

  usePageMeta({
    title: person ? `${person.name} — CINEMAX` : 'CINEMAX',
    description: person
      ? `Filmography of ${person.name}, drawn from verified catalogue credits.`
      : undefined,
    image: person?.image,
    type: 'profile',
    noindex: !person && !loading,
    jsonLd: person
      ? {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: person.name,
          image: person.image,
          jobTitle: person.department,
        }
      : null,
  })

  useEffect(() => {
    if (!person) {
      setRelated([])
      return
    }
    let active = true
    const sample = person.roles.slice(0, 4)
    Promise.all(sample.map((role) => getTitle(role.titleId)))
      .then((titles) => {
        if (!active) return
        const seen = new Map<string, { id: string; name: string; image?: string; count: number }>()
        for (const title of titles) {
          if (!title) continue
          for (const credit of [...title.cast, ...title.directors, ...(title.writers ?? []), ...(title.producers ?? [])]) {
            if (!credit.id || credit.id === person.id) continue
            const existing = seen.get(credit.id)
            if (existing) existing.count += 1
            else seen.set(credit.id, { id: credit.id, name: credit.name, image: credit.image, count: 1 })
          }
        }
        setRelated([...seen.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 8))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [person])

  const roles = useMemo(() => {
    if (!person) return []
    return [...person.roles].sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
  }, [person])

  if (loading) {
    return (
      <div className={`container page ${styles.loading}`}>
        <div className={styles.loadingGrid}>
          <div className={`${styles.loadingPortrait} skeleton`} />
          <div>
            <div className="skeleton" style={{ width: '50%', height: 54 }} />
            <div className="skeleton" style={{ width: '30%', height: 16, marginTop: 20 }} />
            <div className="skeleton" style={{ width: '100%', height: 90, marginTop: 28 }} />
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

  if (!person) {
    return (
      <div className="container page" style={{ paddingTop: 180 }}>
        <div className="error-panel">
          <span className="eyebrow">{t('notfound.eyebrow')}</span>
          <h2 style={{ marginTop: 18 }}>{t('details.notFound.title')}</h2>
          <p>{t('details.notFound.body')}</p>
          <Link to="/people" className="btn btn--primary">
            {t('nav.people')}
          </Link>
        </div>
      </div>
    )
  }

  const knownFor =
    person.knownFor ??
    roles
      .filter((role) => role.poster)
      .slice(0, 3)
      .map((role) => role.title)
      .join(' · ')
  const visible = showAll ? roles : roles.slice(0, 30)

  return (
    <div className={`page ${styles.page}`}>
      <div className={styles.hero}>
        <div className={`container ${styles.heroInner}`}>
          <Link to="/people" className={styles.back}>
            <ArrowLeft size={15} aria-hidden="true" />
            {t('nav.people')}
          </Link>
          <div className={styles.heroGrid}>
            <div className={styles.portrait}>
              <SmartImage
                src={person.image}
                alt={`${person.name} portrait`}
                ratio="1 / 1"
                loading="eager"
                sizes="(max-width: 700px) 50vw, 280px"
                fallback={`${import.meta.env.BASE_URL}images/avatar-placeholder.svg`}
                tmdbWidths={false}
              />
            </div>
            <div className={styles.copy}>
              <span className="eyebrow">{person.department ?? t('nav.people')}</span>
              <h1 className={styles.name} dir="auto">
                {person.name}
              </h1>
              <div className={styles.meta}>
                {knownFor ? <span>{t('details.knownFor')}: {knownFor}</span> : null}
                <span>
                  <Clapperboard size={13} aria-hidden="true" />
                  {roles.length} {t('details.roles')}
                </span>
              </div>
              <p className={styles.bioNote}>{t('details.biographyUnavailable')}</p>
            </div>
          </div>
        </div>
      </div>

      <div className={`container ${styles.body}`}>
        <section className={styles.filmography}>
          <div className={styles.sectionHead}>
            <div>
              <span className="eyebrow">{t('details.peopleAlso')}</span>
              <h2>{t('details.filmography')}</h2>
            </div>
            <span className={styles.count}>
              <Users size={13} aria-hidden="true" />
              {roles.length}
            </span>
          </div>

          {visible.length ? (
            <div className={styles.grid}>
              {visible.map((role, index) => (
                <Link key={`${role.titleId}-${index}`} to={`/title/${role.titleId}`} className={styles.credit}>
                  <span className={styles.poster}>
                    <SmartImage src={role.poster} alt={`${role.title} poster`} ratio="2 / 3" sizes="(max-width: 600px) 28vw, 140px" />
                  </span>
                  <span className={styles.creditTitle}>{role.title}</span>
                  <span className={styles.creditMeta}>
                    {[role.year, t(`card.${role.type}`), role.character || role.job].filter(Boolean).join(' · ')}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className={styles.muted}>{t('browse.empty.body')}</p>
          )}

          {roles.length > 30 && !showAll ? (
            <button type="button" className="btn btn--quiet" onClick={() => setShowAll(true)}>
              {t('common.more')}
            </button>
          ) : null}
        </section>

        {related.length ? (
          <section className={styles.related}>
            <div className={styles.sectionHead}>
              <div>
                <span className="eyebrow">{t('details.collaboratorsEyebrow')}</span>
                <h2>{t('details.collaborators')}</h2>
              </div>
            </div>
            <div className={styles.relatedGrid}>
              {related.map((person) => (
                <Link key={person.id} to={`/person/${person.id}`} className={styles.relatedPerson}>
                  <span className={styles.relatedPortrait}>
                    <SmartImage
                      src={person.image}
                      alt={person.name}
                      ratio="1 / 1"
                      fallback={`${import.meta.env.BASE_URL}images/avatar-placeholder.svg`}
                      sizes="64px"
                      tmdbWidths={false}
                    />
                  </span>
                  <span>
                    <strong>{person.name}</strong>
                    <small>{person.count} shared {person.count === 1 ? 'credit' : 'credits'}</small>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <aside className={styles.sidebar}>
          <div className={styles.infoCard}>
            <h3>{t('details.details')}</h3>
            <dl>
              {person.department ? (
                <div>
                  <dt>{t('nav.people')}</dt>
                  <dd>{person.department}</dd>
                </div>
              ) : null}
              {person.gender ? (
                <div>
                  <dt>{t('details.safety')}</dt>
                  <dd>{person.gender}</dd>
                </div>
              ) : null}
              <div>
                <dt>{t('details.roles')}</dt>
                <dd>{roles.length}</dd>
              </div>
            </dl>
          </div>
          <div className={styles.infoCard}>
            <h3>{t('details.personSource')}</h3>
            <p className={styles.sourceText}>{person.provenance.sourceName}</p>
            <p className={styles.license}>{person.provenance.license}</p>
            <a
              className={styles.sourceLink}
              href={person.provenance.sourceName === 'AniList' ? 'https://anilist.co/' : 'https://www.themoviedb.org/'}
              target="_blank"
              rel="noreferrer noopener"
            >
              {t('footer.sources')}
              <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          </div>
        </aside>
      </div>
    </div>
  )
}
