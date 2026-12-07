import { Link } from 'react-router-dom'
import styles from './BrandMark.module.css'

interface BrandMarkProps {
  compact?: boolean
  subtitle?: boolean
  className?: string
}

export function BrandMark({ compact = false, subtitle = true, className = '' }: BrandMarkProps) {
  return (
    <Link
      to="/"
      className={`${styles.brand} ${compact ? styles.compact : ''} ${className}`.trim()}
      aria-label="CINEMAX — home"
    >
      <span className={styles.mark} aria-hidden="true">
        C
      </span>
      <span className={styles.text}>
        <span className={styles.wordmark}>CINEMAX</span>
        {subtitle && !compact ? <span className={styles.sub}>Streaming catalogue</span> : null}
      </span>
    </Link>
  )
}
