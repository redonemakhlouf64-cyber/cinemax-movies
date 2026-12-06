import { Bookmark, Heart, LogIn, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useWatchlist } from '../context/WatchlistContext'
import { usePageMeta } from '../hooks/usePageMeta'
import { MovieGrid } from '../components/title/MovieGrid'
import { TitleCard } from '../components/title/TitleCard'
import styles from './Watchlist.module.css'

export default function Watchlist() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const { items, favorites, clear, clearFavorites, syncError } = useWatchlist()
  const [tab, setTab] = useState<'watchlist' | 'favorites'>('watchlist')
  const active = tab === 'watchlist' ? items : favorites
  const activeClear = tab === 'watchlist' ? clear : clearFavorites
  usePageMeta({ title: `${tab === 'watchlist' ? t('watchlist.title') : t('favorites.title')} — CINEMAX`, description: t('watchlist.lede'), noindex: true })

  return (
    <div className="container page">
      <header className={styles.head}>
        <span className="eyebrow">CINEMAX · {t('nav.account')}</span>
        <h1>{tab === 'watchlist' ? t('watchlist.title') : t('favorites.title')}</h1>
        <p>{tab === 'watchlist' ? t('watchlist.lede') : t('favorites.lede')}</p>
        {!user ? (
          <p className={styles.syncHint}>
            <LogIn size={14} aria-hidden="true" />
            <span>{t('watchlist.syncHint')}</span>
            <Link to={`/login?returnTo=/watchlist&action=${encodeURIComponent(t('watchlist.title'))}`}>
              {t('auth.signInTitle')}
            </Link>
          </p>
        ) : null}
        {user && syncError ? <p className={styles.syncError} role="alert">{syncError}</p> : null}
        <div className={styles.tabs} role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'watchlist'} className={`${styles.tab} ${tab === 'watchlist' ? styles.tabActive : ''}`} onClick={() => setTab('watchlist')}>
            <Bookmark size={13} aria-hidden="true" /> {t('watchlist.title')} · {items.length}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'favorites'} className={`${styles.tab} ${tab === 'favorites' ? styles.tabActive : ''}`} onClick={() => setTab('favorites')}>
            <Heart size={13} aria-hidden="true" /> {t('favorites.title')} · {favorites.length}
          </button>
        </div>
        {active.length ? (
          <div className={styles.toolbar}>
            <span className={styles.count}>
              {tab === 'watchlist' ? <Bookmark size={13} aria-hidden="true" /> : <Heart size={13} aria-hidden="true" />} {active.length} {t('watchlist.count')}
            </span>
            <button type="button" className="btn btn--quiet" onClick={activeClear}>
              <Trash2 size={14} aria-hidden="true" /> {tab === 'watchlist' ? t('watchlist.clear') : t('favorites.clear')}
            </button>
          </div>
        ) : null}
      </header>

      {active.length ? (
        <MovieGrid>
          {active.map((item, index) => (
            <TitleCard key={item.id} item={item} eager={index < 6} />
          ))}
        </MovieGrid>
      ) : (
        <div className={styles.empty}>
          <div className={styles.emptyMark} aria-hidden="true">
            {tab === 'watchlist' ? <Bookmark size={30} strokeWidth={1.3} /> : <Heart size={30} strokeWidth={1.3} />}
          </div>
          <h2>{tab === 'watchlist' ? t('watchlist.empty.title') : t('favorites.empty.title')}</h2>
          <p>{tab === 'watchlist' ? t('watchlist.empty.body') : t('favorites.empty.body')}</p>
          <Link to="/browse" className="btn btn--gold">
            {t('nav.discover')}
          </Link>
        </div>
      )}
    </div>
  )
}
