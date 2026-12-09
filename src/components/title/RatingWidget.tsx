import { useState } from 'react'
import { Check, Star, Trash2 } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { getRating, localDistribution, removeRating, saveRating } from '../../services/ratings'
import styles from './RatingWidget.module.css'

export function RatingWidget({ titleId, title }: { titleId: string; title: string }) {
  const { t } = useLanguage()
  const existing = getRating(titleId)
  const [score, setScore] = useState(existing?.score ?? 0)
  const [review, setReview] = useState(existing?.review ?? '')
  const [saved, setSaved] = useState(false)
  const [distribution, setDistribution] = useState(localDistribution)
  const max = Math.max(1, ...distribution)

  const save = () => {
    if (!score) return
    saveRating(titleId, score, review)
    setDistribution(localDistribution())
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2200)
  }

  const clear = () => {
    removeRating(titleId)
    setDistribution(localDistribution())
    setScore(0)
    setReview('')
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2200)
  }

  return (
    <section className={styles.wrap} aria-labelledby="ratings-title">
      <div className={styles.head}>
        <div>
          <span className="eyebrow">{t('ratings.title')}</span>
          <h2 id="ratings-title" className={styles.title}>
            {t('ratings.title')}
          </h2>
        </div>
        <span className={styles.localBadge}>{t('ratings.localOnly')}</span>
      </div>

      <p className={styles.prompt}>{t('ratings.prompt')}</p>

      <div className={styles.scale} role="group" aria-label={t('ratings.prompt')}>
        {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
          <button
            key={value}
            type="button"
            className={`${styles.score} ${score === value ? styles.selected : ''}`}
            onClick={() => setScore(value)}
            aria-pressed={score === value}
            aria-label={`${value} / 10`}
          >
            {value}
          </button>
        ))}
      </div>

      <label className={styles.reviewField}>
        <span>{t('ratings.review')}</span>
        <textarea
          value={review}
          onChange={(event) => setReview(event.target.value)}
          placeholder={t('ratings.reviewPlaceholder')}
          rows={3}
          maxLength={600}
        />
      </label>

      <div className={styles.actions}>
        <button type="button" className="btn btn--primary" onClick={save} disabled={!score}>
          <Check size={15} aria-hidden="true" />
          {t('ratings.save')}
        </button>
        {existing ? (
          <button type="button" className="btn btn--quiet" onClick={clear}>
            <Trash2 size={14} aria-hidden="true" />
            {t('ratings.remove')}
          </button>
        ) : null}
        {existing ? (
          <span className={styles.saved}>
            <Star size={12} fill="currentColor" aria-hidden="true" />
            {t('ratings.your')}: {existing.score}/10
          </span>
        ) : null}
        {saved ? <span className={styles.saved}>{t('ratings.saved')}</span> : null}
      </div>

      {distribution.some((value) => value > 0) ? (
        <div className={styles.distribution}>
          <p>{t('ratings.distribution')}</p>
          <div className={styles.bars}>
            {distribution.map((count, index) => (
              <span key={index} className={styles.barRow}>
                <span>{index + 1}</span>
                <span className={styles.barTrack}>
                  <span className={styles.barFill} style={{ width: `${(count / max) * 100}%` }} />
                </span>
                <span>{count}</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className={styles.community}>
        <h3>{t('ratings.community')}</h3>
        <p>{t('ratings.communityBody')}</p>
        <p>{t('ratings.sources')}</p>
        <p className={styles.note}>{t('ratings.backendNote')} — {title}</p>
      </div>
    </section>
  )
}
