import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, BadgeCheck, Pause, Play, Star } from 'lucide-react'
import type { MediaTitle } from '../../types'
import { useLanguage } from '../../context/LanguageContext'
import { useStreaming } from '../../context/StreamingContext'
import { formatRating, genreLabel, languageName } from '../../i18n'
import { SmartImage } from '../ui/SmartImage'
import styles from './Hero.module.css'

interface HeroProps {
  items: MediaTitle[]
}

const DURATION = 9000

export function Hero({ items }: HeroProps) {
  const { t, lang } = useLanguage()
  const { isWatchable } = useStreaming()
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const handler = () => setReduced(mq.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  const go = useCallback(
    (next: number) => {
      setActive(((next % items.length) + items.length) % items.length)
    },
    [items.length],
  )

  useEffect(() => {
    if (paused || reduced || items.length < 2) return
    timer.current = window.setTimeout(() => go(active + 1), DURATION)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [active, paused, reduced, go, items.length])

  if (!items.length) return null
  const item = items[active]
  const isSeries = item.type === 'series' || item.type === 'anime'
  const watchable = isWatchable(item.id)

  return (
    <section className={styles.hero} aria-label={t('hero.eyebrow')}>
      <div className={styles.media} key={item.id}>
        <SmartImage
          src={item.backdrop ?? item.poster}
          alt=""
          loading="eager"
          sizes="100vw"
          className={styles.image}
        />
      </div>
      <div className={styles.veil} aria-hidden="true" />
      <div className={styles.vignette} aria-hidden="true" />
      <span className={styles.sideNote} aria-hidden="true">
        CINEMAX — SELECTION {String(active + 1).padStart(2, '0')}
      </span>

      <div className={`container ${styles.content}`}>
        <div className={styles.copy} key={`copy-${item.id}`}>
          <span className="eyebrow">{t('hero.eyebrow')}</span>
          <h1 className={styles.title} dir="auto">
            {item.title}
          </h1>
          {item.originalTitle && item.originalTitle !== item.title ? (
            <p className={styles.original} dir="auto">
              {item.originalTitle}
            </p>
          ) : null}

          <div className={styles.meta}>
            {item.rating ? (
              <span className={styles.rating}>
                <Star size={13} fill="currentColor" aria-hidden="true" />
                {formatRating(item.rating)}
              </span>
            ) : null}
            {item.year ? <span>{item.year}</span> : null}
            {isSeries && item.seasons ? (
              <span>
                {item.seasons} {t('hero.seasons')}
              </span>
            ) : null}
            {item.runtime ? (
              <span>
                {item.runtime} {t('hero.min')}
              </span>
            ) : null}
            {item.genres.slice(0, 3).map((genre) => (
              <span key={genre} className={styles.genre}>
                {genreLabel(genre, lang)}
              </span>
            ))}
            {item.language ? <span>{languageName(item.language, lang)}</span> : null}
          </div>

          <p className={styles.overview} dir="auto">{item.overview || item.tagline || t('details.noOverview')}</p>

          <div className={styles.actions}>
            {watchable ? (
              <Link to={`/watch/${item.id}`} className="btn btn--primary" data-testid="hero-watch-now">
                <Play size={15} fill="currentColor" aria-hidden="true" />
                {t('player.watchNow')}
              </Link>
            ) : null}
            <Link to={`/title/${item.id}`} className={watchable ? 'btn btn--ghost' : 'btn btn--primary'}>
              {t('hero.explore')}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
            {watchable ? (
              <span className={styles.watchNote}><BadgeCheck size={13} aria-hidden="true" /> {t('player.available')}</span>
            ) : null}
          </div>
        </div>

        <div className={styles.footerBar}>
          <div className={styles.slides} role="tablist" aria-label={t('hero.eyebrow')}>
            {items.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={index === active}
                aria-label={`${t('hero.slide')} ${index + 1}: ${slide.title}`}
                className={`${styles.slideBtn} ${index === active ? styles.slideActive : ''}`}
                onClick={() => go(index)}
              >
                <span className={styles.slideIndex}>{String(index + 1).padStart(2, '0')}</span>
                <span className={styles.slideTitle}>{slide.title}</span>
                <span className={styles.slideLine}>
                  {index === active ? (
                    <span
                      className={styles.slideProgress}
                      style={{ animationDuration: `${DURATION}ms`, animationPlayState: paused || reduced ? 'paused' : 'running' }}
                    />
                  ) : null}
                </span>
              </button>
            ))}
          </div>
          {items.length > 1 ? (
            <button
              type="button"
              className={styles.pauseBtn}
              onClick={() => setPaused((v) => !v)}
              aria-label={paused ? t('hero.play') : t('hero.pause')}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
