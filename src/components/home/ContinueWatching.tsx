import { Link } from 'react-router-dom'
import { Play, X } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { usePlayback } from '../../context/PlaybackContext'
import { SmartImage } from '../ui/SmartImage'
import styles from './ContinueWatching.module.css'

function formatTime(seconds: number): string {
  const total = Math.floor(seconds)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

export function ContinueWatching() {
  const { t } = useLanguage()
  const { continueWatching, removeProgress } = usePlayback()
  if (!continueWatching.length) return null

  return (
    <div className={styles.row}>
      {continueWatching.map((entry) => {
        const percent = entry.duration ? Math.min(100, (entry.position / entry.duration) * 100) : 0
        return (
          <article key={`${entry.titleId}:${entry.sourceId}`} className={styles.card}>
            <Link to={`/watch/${entry.titleId}?source=${encodeURIComponent(entry.sourceId)}`} className={styles.posterLink}>
              <SmartImage src={entry.poster} alt={`${entry.title} poster`} ratio="16 / 9" sizes="280px" />
              <span className={styles.play}><Play size={16} fill="currentColor" aria-hidden="true" /></span>
              <span className={styles.time}>{formatTime(entry.position)} / {formatTime(entry.duration)}</span>
              <span className={styles.progress}><span style={{ width: `${percent}%` }} /></span>
            </Link>
            <div className={styles.copy}>
              <Link to={`/watch/${entry.titleId}?source=${encodeURIComponent(entry.sourceId)}`} className={styles.title}>{entry.title}</Link>
              <span>{entry.type} · {t('player.localProgress')}</span>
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
