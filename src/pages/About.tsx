import { Link } from 'react-router-dom'
import { ArrowUpRight, ShieldCheck } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useAsync } from '../hooks/useAsync'
import { usePageMeta } from '../hooks/usePageMeta'
import { getManifest } from '../services/data'
import { formatNumber } from '../i18n'
import styles from './About.module.css'

export default function About() {
  const { t, lang } = useLanguage()
  usePageMeta({ title: t('seo.about'), description: t('about.lede') })
  const { data: manifest } = useAsync(() => getManifest(), [])

  return (
    <div className={`page ${styles.page}`}>
      <header className={styles.hero}>
        <div className="container">
          <span className="eyebrow">{t('about.eyebrow')}</span>
          <h1 className={styles.title}>{t('about.title')}</h1>
          <p className={styles.lede}>{t('about.lede')}</p>
        </div>
      </header>

      <div className={`container ${styles.body}`}>
        <section className={styles.intro}>
          <div>
            <p>{t('about.body1')}</p>
            <p>{t('about.body2')}</p>
          </div>
          <aside className={styles.note}>
            <ShieldCheck size={20} aria-hidden="true" />
            <p>{t('stats.noFabrication')}</p>
          </aside>
        </section>

        {manifest ? (
          <section className={styles.statsSection}>
            <div className={styles.sectionHead}>
              <span className="eyebrow">{t('about.statsTitle')}</span>
              <p>{t('about.numbers')}</p>
            </div>
            <div className={styles.stats}>
              {[
                { value: manifest.counts.movies, label: t('stats.movies') },
                { value: manifest.counts.series, label: t('stats.series') },
                { value: manifest.counts.anime, label: t('stats.anime') },
                { value: manifest.counts.people, label: t('stats.people') },
                { value: manifest.counts.titles, label: t('stats.titles') },
              ].map((stat) => (
                <div key={stat.label} className={styles.stat}>
                  <span className={styles.statValue}>{formatNumber(stat.value, lang)}</span>
                  <span className={styles.statLabel}>{stat.label}</span>
                </div>
              ))}
            </div>
            <p className={styles.generated}>
              {manifest.version} · {new Date(manifest.generatedAt).toLocaleDateString(lang === 'ar' ? 'ar' : 'en-GB', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </p>
          </section>
        ) : null}

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <span className="eyebrow">{t('about.dataTitle')}</span>
            <h2>{t('footer.sources')}</h2>
          </div>
          <div className={styles.sources}>
            {manifest?.sources.map((source) => (
              <article key={source.id} className={styles.source}>
                <div className={styles.sourceTop}>
                  <h3>{source.name}</h3>
                  <a href={source.url} target="_blank" rel="noreferrer noopener" aria-label={`${source.name} on GitHub`}>
                    <ArrowUpRight size={15} />
                  </a>
                </div>
                <p className={styles.sourceLicense}>{source.license}</p>
                <p className={styles.sourceFields}>{source.fields.join(' · ')}</p>
                <p className={styles.sourceDate}>Retrieved {source.retrievedAt}</p>
                {source.licenseUrl ? (
                  <a className={styles.sourceLink} href={source.licenseUrl} target="_blank" rel="noreferrer noopener">
                    {t('footer.licenses')}
                  </a>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.split}>
            <div>
              <span className="eyebrow">{t('about.rightsTitle')}</span>
              <h2>{t('about.rightsTitle')}</h2>
              <p>{t('about.rightsBody')}</p>
            </div>
            <div>
              <span className="eyebrow">{t('about.moderationTitle')}</span>
              <h2>{t('about.moderationTitle')}</h2>
              <p>{t('about.moderationBody')}</p>
              {manifest ? (
                <p className={styles.moderationCounts}>
                  {manifest.counts.animeApproved} approved · {manifest.counts.animeReview} held for review ·{' '}
                  {manifest.counts.animeRejected} rejected
                </p>
              ) : null}
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.disclaimer}>
            <h2>{t('footer.legal')}</h2>
            <p>{t('footer.dataBody')}</p>
            <p>{t('footer.disclaimer')}</p>
            <p>{t('footer.built')}</p>
            <Link to="/browse" className="btn btn--quiet">
              {t('section.explore')}
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
