import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { useAsync } from '../../hooks/useAsync'
import { getManifest } from '../../services/data'
import { BrandMark } from '../ui/BrandMark'
import styles from './Footer.module.css'

export function Footer() {
  const { t, lang } = useLanguage()
  const { data: manifest } = useAsync(() => getManifest(), [])

  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.top}>
          <div className={styles.brandCol}>
            <BrandMark />
            <p className={styles.tagline}>{t('brand.tagline')}</p>
            <p className={styles.lede}>{t('stats.noFabrication')}</p>
            {manifest ? (
              <p className={styles.release}>
                {t('footer.version')} {manifest.version} · {manifest.counts.titles.toLocaleString(lang === 'ar' ? 'ar' : 'en')}{' '}
                {t('stats.titles')}
              </p>
            ) : null}
          </div>

          <nav className={styles.linkCol} aria-label={t('footer.nav')}>
            <h2>{t('footer.nav')}</h2>
            <Link to="/">{t('nav.home')}</Link>
            <Link to="/browse">{t('nav.discover')}</Link>
            <Link to="/browse?type=movie">{t('nav.movies')}</Link>
            <Link to="/browse?type=series">{t('nav.tv')}</Link>
            <Link to="/browse?type=anime">{t('nav.anime')}</Link>
            <Link to="/people">{t('nav.people')}</Link>
          </nav>

          <nav className={styles.linkCol} aria-label={t('footer.catalogue')}>
            <h2>{t('footer.catalogue')}</h2>
            <Link to="/browse?genre=Action">Action</Link>
            <Link to="/browse?genre=Drama">Drama</Link>
            <Link to="/browse?genre=Comedy">Comedy</Link>
            <Link to="/browse?genre=Horror">Horror</Link>
            <Link to="/browse?genre=Science%20Fiction">Science Fiction</Link>
            <Link to="/about">{t('footer.method')}</Link>
          </nav>

          <div className={styles.linkCol}>
            <h2>{t('footer.sources')}</h2>
            <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer noopener">
              TMDB <ArrowUpRight size={12} aria-hidden="true" />
            </a>
            <a href="https://www.imdb.com/" target="_blank" rel="noreferrer noopener">
              IMDb <ArrowUpRight size={12} aria-hidden="true" />
            </a>
            <a href="https://anilist.co/" target="_blank" rel="noreferrer noopener">
              AniList <ArrowUpRight size={12} aria-hidden="true" />
            </a>
            <a href="https://www.themoviedb.org/documentation/api/terms-of-use" target="_blank" rel="noreferrer noopener">
              {t('footer.licenses')} <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className={styles.legal}>
          <div>
            <h3>{t('footer.legal')}</h3>
            <p>{t('footer.dataBody')}</p>
            <p>{t('footer.disclaimer')}</p>
          </div>
          <div className={styles.legalMeta}>
            <p>{t('footer.built')}</p>
            <p>
              © {new Date().getFullYear()} CINEMAX. {t('footer.rights')}
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
