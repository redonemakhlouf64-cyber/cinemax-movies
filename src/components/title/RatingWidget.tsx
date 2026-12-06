import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Loader2, Star, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { getRating, localDistribution, removeRating, saveRating } from '../../services/ratings'
import { deleteRemoteRating, fetchRating, saveRemoteRating } from '../../services/user-data'
import styles from './RatingWidget.module.css'

interface DisplayRating {
  score: number
  review?: string
}

export function RatingWidget({ titleId, title }: { titleId: string; title: string }) {
  const { t } = useLanguage()
  const { user } = useAuth()
  const initial = getRating(titleId)
  const [score, setScore] = useState(initial?.score ?? 0)
  const [review, setReview] = useState(initial?.review ?? '')
  const [existing, setExisting] = useState<DisplayRating | null>(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [distribution, setDistribution] = useState(localDistribution)
  const max = Math.max(1, ...distribution)

  useEffect(() => {
    let active = true
    setError(null)

    if (!user) {
      const local = getRating(titleId)
      setExisting(local)
      setScore(local?.score ?? 0)
      setReview(local?.review ?? '')
      return () => {
        active = false
      }
    }

    // Signed-in ratings live in the account. A rating made anonymously on this
    // browser is imported once if the account has no rating for the title yet.
    fetchRating(user.id, titleId)
      .then(async (remote) => {
        if (!active) return
        if (remote) {
          // Mirror the account value locally so signing out keeps the last
          // known rating and an old browser value cannot reappear later.
          saveRating(titleId, remote.score, remote.review)
          setExisting(remote)
          setScore(remote.score)
          setReview(remote.review ?? '')
          return
        }
        const local = getRating(titleId)
        if (!local) {
          setExisting(null)
          return
        }
        const imported = await saveRemoteRating(user.id, titleId, title, local.score, local.review)
        if (!active) return
        setExisting(imported)
        setScore(imported.score)
        setReview(imported.review ?? '')
      })
      .catch((reason: unknown) => {
        if (!active) return
        setError(reason instanceof Error ? reason.message : t('ratings.error'))
      })

    return () => {
      active = false
    }
  }, [user, titleId, title, t])

  const save = async () => {
    if (!score) return
    setBusy(true)
    setError(null)
    try {
      if (user) {
        const stored = await saveRemoteRating(user.id, titleId, title, score, review)
        saveRating(titleId, stored.score, stored.review)
        setExisting(stored)
        setReview(stored.review ?? '')
      } else {
        saveRating(titleId, score, review)
        setExisting(getRating(titleId))
      }
      setDistribution(localDistribution())
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2200)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('ratings.error'))
    } finally {
      setBusy(false)
    }
  }

  const clear = async () => {
    setBusy(true)
    setError(null)
    try {
      if (user) {
        await deleteRemoteRating(user.id, titleId)
        removeRating(titleId)
      } else {
        removeRating(titleId)
      }
      setExisting(null)
      setScore(0)
      setReview('')
      setDistribution(localDistribution())
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2200)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('ratings.error'))
    } finally {
      setBusy(false)
    }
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
        <span className={styles.localBadge}>{user ? t('ratings.accountBadge') : t('ratings.localOnly')}</span>
      </div>

      <p className={styles.prompt}>{t(user ? 'ratings.promptAccount' : 'ratings.prompt')}</p>

      <div className={styles.scale} role="group" aria-label={t('ratings.prompt')}>
        {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
          <button
            key={value}
            type="button"
            className={`${styles.score} ${score === value ? styles.selected : ''}`}
            onClick={() => setScore(value)}
            aria-pressed={score === value}
            aria-label={`${value} / 10`}
            disabled={busy}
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
          disabled={busy}
        />
      </label>

      {error ? (
        <p className={styles.error} role="alert">
          <AlertTriangle size={13} aria-hidden="true" /> {error}
        </p>
      ) : null}

      <div className={styles.actions}>
        <button type="button" className="btn btn--gold" onClick={save} disabled={!score || busy}>
          {busy ? <Loader2 size={15} className={styles.spin} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
          {t('ratings.save')}
        </button>
        {existing ? (
          <button type="button" className="btn btn--quiet" onClick={clear} disabled={busy}>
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
        {saved ? (
          <span className={styles.saved}>
            {user ? t('ratings.accountSaved') : t('ratings.localSaved')}
          </span>
        ) : null}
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
