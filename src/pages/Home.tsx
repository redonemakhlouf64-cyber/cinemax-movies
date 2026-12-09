import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useAsync } from '../hooks/useAsync'
import { usePageMeta } from '../hooks/usePageMeta'
import { getHome, getPeopleIndex } from '../services/data'
import { formatNumber } from '../i18n'
import { Hero } from '../components/home/Hero'
import { ContinueWatching } from '../components/home/ContinueWatching'
import { RecentlyViewed } from '../components/home/RecentlyViewed'
import { Carousel } from '../components/home/Carousel'
import { GenreGrid } from '../components/home/GenreGrid'
import { PeopleStrip } from '../components/home/PeopleStrip'
import { SectionHeader } from '../components/ui/SectionHeader'
import { usePlayback } from '../context/PlaybackContext'
import { useStreaming } from '../context/StreamingContext'
import { TitleCard } from '../components/title/TitleCard'
import { MovieGrid } from '../components/title/MovieGrid'
import styles from './Home.module.css'

export default function Home() {
  const { t, lang } = useLanguage()
  const { continueWatching, recentlyViewed } = usePlayback()
  const { catalog } = useStreaming()
  usePageMeta({
    title: t('seo.home'),
    description: t('about.lede'),
  })

  // The hero must not wait for the 2.7 MB people index. Load the home payload
  // first and let the below-the-fold people strip fill in when its own request
  // resolves. This turns one slow compound request into two independent ones.
  const { data: home, loading, error, retry } = useAsync(() => getHome(), [])
  const { data: people } = useAsync(() => getPeopleIndex(), [])

  if (loading) {
    return (
      <div className={styles.loading}>
        <div className={`${styles.heroSkeleton} skeleton`} />
        <div className="container">
          <div className={styles.gridSkeleton}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className={styles.cardSkeleton}>
                <div className={`${styles.posterSkeleton} skeleton`} />
                <div className={`${styles.lineSkeleton} skeleton`} />
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (error || !home) {
    return (
      <div className="container page">
        <div className="error-panel" style={{ marginTop: 160 }}>
          <h2>{t('browse.error.title')}</h2>
          <p>{t('browse.error.body')}</p>
          <button type="button" className="btn btn--primary" onClick={retry}>
            {t('browse.retry')}
          </button>
        </div>
      </div>
    )
  }

  const peopleTop = people ? [...people].sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0)).slice(0, 8) : []

  return (
    <div className="page">
      <Hero items={home.hero} />

      <section className={styles.statsBand} aria-label={t('stats.verified')}>
        <div className={`container ${styles.statsInner}`}>
          <div className={styles.stats}>
            {[
              { value: home.stats.movies, label: t('stats.movies') },
              { value: home.stats.series, label: t('stats.series') },
              { value: home.stats.anime, label: t('stats.anime') },
              { value: home.stats.people, label: t('stats.people') },
              { value: catalog?.stats.verifiedTitles ?? 0, label: t('stats.playable'), accent: true },
            ].map((stat) => (
              <div key={stat.label} className={styles.stat}>
                <span className={styles.statValue}>{formatNumber(stat.value, lang)}</span>
                <span className={`${styles.statLabel} ${'accent' in stat && stat.accent ? styles.statAccent : ''}`}>{stat.label}</span>
              </div>
            ))}
          </div>
          <p className={styles.statsNote}>{t('stats.noFabrication')}</p>
        </div>
      </section>

      {continueWatching.length ? (
        <section className="section" data-testid="continue-watching">
          <div className="container">
            <SectionHeader eyebrowKey="player.continueEyebrow" titleKey="player.continue" viewAllTo="/browse?watchable=1" />
            <ContinueWatching />
          </div>
        </section>
      ) : null}

      {recentlyViewed.length ? (
        <section className="section" data-testid="recently-viewed">
          <div className="container">
            <SectionHeader eyebrowKey="player.recentEyebrow" titleKey="player.recentlyViewed" />
            <RecentlyViewed />
          </div>
        </section>
      ) : null}

      {home.sections.map((section) => {
        if (section.key === 'genres') {
          return (
            <section key={section.key} className="section">
              <div className="container">
                <SectionHeader eyebrowKey="section.genres.eyebrow" titleKey="section.genres" viewAllTo="/browse" viewAllKey="section.explore" />
                <GenreGrid genres={home.genreHighlights} />
              </div>
            </section>
          )
        }
        if (!section.items.length) return null
        if (section.key === 'people') {
          if (!peopleTop.length) return null
          return (
            <section key={section.key} className="section section--tight">
              <div className="container">
                <SectionHeader eyebrowKey="section.people.eyebrow" titleKey="section.people" viewAllTo="/people" />
                <PeopleStrip people={peopleTop} />
              </div>
            </section>
          )
        }
        return (
          <section key={section.key} className="section">
            <div className="container">
              <SectionHeader
                eyebrowKey={section.eyebrowKey ?? 'section.trending.eyebrow'}
                titleKey={section.titleKey ?? 'section.trending'}
                viewAllTo={section.viewAllTo}
              />
              {section.layout === 'carousel' || section.layout === 'ranked' ? (
                <Carousel items={section.items} ranked={section.layout === 'ranked'} />
              ) : (
                <MovieGrid>
                  {section.items.map((item) => (
                    <TitleCard key={item.id} item={item} />
                  ))}
                </MovieGrid>
              )}
            </div>
          </section>
        )
      })}

      <section className="section section--tight">
        <div className="container">
          <div className={styles.spotlight}>
            <div className={styles.spotlightImage}>
              {home.spotlight[0] ? (
                <img src={home.spotlight[0].poster} alt={`${home.spotlight[0].title} poster`} loading="lazy" decoding="async" />
              ) : null}
            </div>
            <div className={styles.spotlightCopy}>
              <span className="eyebrow">{t('section.spotlight')}</span>
              <h2>{t('stats.noFabrication')}</h2>
              <p>{t('about.body2')}</p>
              <Link to="/about" className={styles.textLink}>
                {t('footer.method')}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <div className={styles.spotlightList}>
              {home.spotlight.slice(1, 4).map((item) => (
                <Link key={item.id} to={`/title/${item.id}`} className={styles.spotlightItem}>
                  <span>{item.title}</span>
                  <span>{item.year}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className={styles.newsletter}>
            <div>
              <span className="eyebrow">{t('newsletter.eyebrow')}</span>
              <h2 className={styles.newsletterTitle}>{t('newsletter.title')}</h2>
            </div>
            <div className={styles.newsletterBody}>
              <p>{t('newsletter.body')}</p>
              <span className={styles.newsletterNote}>{t('newsletter.note')}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
