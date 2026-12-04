import { Bookmark, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { useWatchlist } from '../context/WatchlistContext'
import { usePageMeta } from '../hooks/usePageMeta'
import { MovieGrid } from '../components/title/MovieGrid'
import { TitleCard } from '../components/title/TitleCard'
import styles from './Watchlist.module.css'

export default function Watchlist() {
  const { t } = useLanguage()
  const { items, clear } = useWatchlist()
  usePageMeta({ title: `${t('watchlist.title')} — CINEMAX`, description: t('watchlist.lede'), noindex: true })

  return (
    <div className="container page">
      <header className={styles.head}>
        <span className="eyebrow">CINEMAX · {t('nav.watchlist')}</span>
        <h1>{t('watchlist.title')}</h1>
        <p>{t('watchlist.lede')}</p>
        {items.length ? (
          <div className={styles.toolbar}>
            <span className={styles.count}>
              <Bookmark size={13} aria-hidden="true" /> {items.length} {t('watchlist.count')}
            </span>
            <button type="button" className="btn btn--quiet" onClick={clear}>
              <Trash2 size={14} aria-hidden="true" /> {t('watchlist.clear')}
            </button>
          </div>
        ) : null}
      </header>

      {items.length ? (
        <MovieGrid>
          {items.map((item, index) => (
            <TitleCard key={item.id} item={item} eager={index < 6} />
          ))}
        </MovieGrid>
      ) : (
        <div className={styles.empty}>
          <div className={styles.emptyMark} aria-hidden="true">
            <Bookmark size={30} strokeWidth={1.3} />
          </div>
          <h2>{t('watchlist.empty.title')}</h2>
          <p>{t('watchlist.empty.body')}</p>
          <Link to="/browse" className="btn btn--gold">
            {t('nav.discover')}
          </Link>
        </div>
      )}
    </div>
  )
}
