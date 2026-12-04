import { Link } from 'react-router-dom'
import { Bookmark, Play, Star } from 'lucide-react'
import type { TitleSummary } from '../../types'
import { formatNumber, formatRating, genreLabel } from '../../i18n'
import { useLanguage } from '../../context/LanguageContext'
import { useWatchlist } from '../../context/WatchlistContext'
import { useStreaming } from '../../context/StreamingContext'
import { SmartImage } from '../ui/SmartImage'
import styles from './TitleCard.module.css'

interface TitleCardProps {
  item: TitleSummary
  rank?: number
  eager?: boolean
  size?: 'default' | 'compact'
}

export function TitleCard({ item, rank, eager = false, size = 'default' }: TitleCardProps) {
  const { lang, t } = useLanguage()
  const { has, toggle } = useWatchlist()
  const { isWatchable } = useStreaming()
  const saved = has(item.id)
  const watchable = isWatchable(item.id)
  const typeLabel = t(`card.${item.type}`)
  const genre = item.genres[0] ? genreLabel(item.genres[0], lang) : ''
  const meta = [item.year, genre].filter(Boolean).join(' · ')

  return (
    <article className={`${styles.card} ${size === 'compact' ? styles.compact : ''}`}>
      <div className={styles.posterWrap}>
        <Link to={`/title/${item.id}`} className={styles.link} aria-label={`${item.title}${item.year ? `, ${item.year}` : ''} — ${typeLabel}`}>
          <div className={styles.frame}>
          <SmartImage
            src={item.poster}
            alt={`${item.title} poster`}
            ratio="2 / 3"
            sizes="(max-width: 600px) 44vw, (max-width: 1100px) 24vw, 210px"
            loading={eager ? 'eager' : 'lazy'}
          />
          <div className={styles.scrim} aria-hidden="true" />
          {typeof rank === 'number' && <span className={styles.rank}>{String(rank).padStart(2, '0')}</span>}
          {item.rating ? (
            <span className={styles.rating} title={`${t('card.rating')} ${formatRating(item.rating)}`}>
              <Star size={10} strokeWidth={2} aria-hidden="true" />
              {formatRating(item.rating)}
            </span>
          ) : null}
          <span className={styles.type}>{typeLabel}</span>
          {watchable ? (
            <span className={styles.watchable} data-testid="card-watchable">
              <Play size={9} fill="currentColor" aria-hidden="true" /> {t('player.watchNow')}
            </span>
          ) : null}
            <span className={styles.hoverLabel}>
              {t('card.view')}
              <span aria-hidden="true">→</span>
            </span>
          </div>
        </Link>
        <button
          type="button"
          className={`${styles.save} ${saved ? styles.saved : ''}`}
          onClick={() => toggle(item)}
          aria-pressed={saved}
          aria-label={saved ? t('watchlist.remove') : t('watchlist.add')}
          title={saved ? t('watchlist.remove') : t('watchlist.add')}
        >
          <Bookmark size={13} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>
      <Link to={`/title/${item.id}`} className={styles.bodyLink}>
        <div className={styles.body}>
          <h3 className={styles.title}>{item.title}</h3>
          <p className={styles.meta}>
            {meta}
            {item.votes ? <span className={styles.votes}> · {formatNumber(item.votes, lang)} {t('card.votes')}</span> : null}
          </p>
        </div>
      </Link>
    </article>
  )
}
