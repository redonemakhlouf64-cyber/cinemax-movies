import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import type { GenreInfo } from '../../types'
import { genreLabel } from '../../i18n'
import { useLanguage } from '../../context/LanguageContext'
import styles from './GenreGrid.module.css'

export function GenreGrid({ genres }: { genres: GenreInfo[] }) {
  const { lang, t } = useLanguage()
  if (!genres.length) return null
  return (
    <div className={styles.grid}>
      {genres.slice(0, 7).map((genre, index) => (
        <Link
          key={genre.name}
          to={`/browse?genre=${encodeURIComponent(genre.name)}`}
          className={`${styles.card} ${index === 0 ? styles.featured : ''}`}
        >
          {genre.image ? (
            <img src={genre.image} alt="" loading="lazy" decoding="async" className={styles.image} />
          ) : (
            <span className={styles.image} aria-hidden="true" />
          )}
          <span className={styles.overlay} aria-hidden="true" />
          <span className={styles.content}>
            <span className={styles.name}>{genreLabel(genre.name, lang)}</span>
            <span className={styles.count}>
              {genre.count} {t('browse.genreCount')}
            </span>
          </span>
          <span className={styles.arrow} aria-hidden="true">
            <ArrowUpRight size={18} />
          </span>
        </Link>
      ))}
    </div>
  )
}
