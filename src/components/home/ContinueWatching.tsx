import { Link } from 'react-router-dom'
import { Play, X } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { usePlayback } from '../../context/PlaybackContext'
import { SmartImage } from '../ui/SmartImage'
import styles from './ContinueWatching.module.css'

function formatTime(seconds: number): string {
  const total = Math.floor(Math.max(0, seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function watchHref(entry: { titleId: string; sourceId: string; seasonNumber?: number; episodeNumber?: number; episodeId?: string }) {
  if (typeof entry.seasonNumber === 'number' && (typeof entry.episodeNumber === 'number' || entry.episodeId)) {
    const segment = typeof entry.episodeNumber === 'number' ? String(entry.episodeNumber) : encodeURIComponent(entry.episodeId as string)
    return `/watch/${entry.titleId}/season/${entry.seasonNumber}/episode/${segment}`
  }
  return `/watch/${entry.titleId}?source=${encodeURIComponent(entry.sourceId)}`
}

function episodeLabel(seasonNumber?: number, episodeNumber?: number) {
  if (typeof seasonNumber !== 'number' || typeof episodeNumber !== 'number') return null
  return `S${seasonNumber}E${String(episodeNumber).padStart(2, '0')}`
}

export function ContinueWatching() {
  const { t } = useLanguage()
  const { continueWatching, removeProgress } = usePlayback()
  if (!continueWatching.length) return null

  return (
    <div className={styles.row} data-testid="continue-watching-row">
      {continueWatching.map((entry) => {
        const percent = entry.duration ? Math.min(100, (entry.position / entry.duration) * 100) : 0
        const href = watchHref(entry)
        const ep = entry.episodeLabel || episodeLabel(entry.seasonNumber, entry.episodeNumber)
        const subtitle = entry.episodeId
          ? [ep, entry.episodeTitle].filter(Boolean).join(' · ')
          : `${entry.type} · ${t('player.localProgress')}`
        return (
          <article key={`${entry.titleId}:${entry.sourceId}`} className={styles.card} data-testid="continue-watching-card">
            <Link to={href} className={styles.posterLink}>
              <SmartImage src={entry.poster} alt={`${entry.title} poster`} ratio="16 / 9" sizes="280px" />
              <span className={styles.play}><Play size={16} fill="currentColor" aria-hidden="true" /></span>
              {entry.duration > 0 ? <span className={styles.time}>{formatTime(entry.position)} / {formatTime(entry.duration)}</span> : ep ? <span className={styles.time}>{ep}</span> : null}
              {entry.duration > 0 ? <span className={styles.progress}><span style={{ width: `${percent}%` }} /></span> : null}
            </Link>
            <div className={styles.copy}>
              <Link to={href} className={styles.title}>{entry.title}</Link>
              <span>{subtitle}</span>
            </div>
            <button
              type="button"
              className={styles.remove}
              onClick={() => removeProgress(`${entry.titleId}:${entry.sourceId}`)}
              aria-label={t('player.removeContinue')}
            >
              <X size={13} aria-hidden="true" />
            </button>
          </article>
        )
      })}
    </div>
  )
}
