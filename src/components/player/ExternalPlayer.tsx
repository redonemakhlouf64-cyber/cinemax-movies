import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Globe2, RefreshCw, ShieldAlert } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import type { NexStreamEmbedTarget } from '../../services/providers/nexstream/types'
import styles from './ExternalPlayer.module.css'

interface ExternalPlayerProps {
  target: NexStreamEmbedTarget
  titleName: string
  episodeLabel?: string
}

type Phase = 'loading' | 'loaded' | 'timeout'

/**
 * Provider-hosted iframe. This is deliberately separate from VideoPlayer so a
 * visitor can never mistake an external embed for the verified internal player.
 *
 * A cross-origin iframe cannot be trusted to report real playback state. The
 * only claim made here is that the provider frame finished loading; the
 * provider controls the video element, its language, and its availability.
 */
export function ExternalPlayer({ target, titleName, episodeLabel }: ExternalPlayerProps) {
  const { t } = useLanguage()
  const [phase, setPhase] = useState<Phase>('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    setPhase('loading')
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      setPhase((current) => (current === 'loading' ? 'timeout' : current))
    }, 20_000)
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [target.url, reloadKey])

  const onLoad = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    setPhase('loaded')
  }

  const retry = () => {
    setReloadKey((value) => value + 1)
  }

  const label = episodeLabel ? `${titleName} — ${episodeLabel}` : titleName

  return (
    <section className={styles.wrap} data-testid="external-player" data-provider={target.providerId}>
      <div className={styles.frame}>
        <iframe
          key={reloadKey}
          src={target.url}
          title={`${target.providerName}: ${label}`}
          className={styles.iframe}
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="origin"
          sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
          onLoad={onLoad}
        />
        {phase === 'loading' ? (
          <div className={styles.status} role="status" aria-live="polite">
            <span className={styles.spinner} aria-hidden="true" />
            {t('player.externalLoading')}
          </div>
        ) : null}
        {phase === 'timeout' ? (
          <div className={styles.error} role="alert">
            <ShieldAlert size={26} aria-hidden="true" />
            <strong>{t('player.externalTimeout')}</strong>
            <p>{t('player.externalTimeoutBody')}</p>
            <button type="button" className="btn btn--quiet" onClick={retry}>
              <RefreshCw size={14} aria-hidden="true" />
              {t('player.externalRetry')}
            </button>
          </div>
        ) : null}
      </div>

      <div className={styles.bar}>
        <div className={styles.provider}>
          <Globe2 size={15} aria-hidden="true" />
          <div>
            <strong>{target.providerName}</strong>
            <span>{t('player.externalProviderNote')}</span>
          </div>
        </div>
        <div className={styles.badges}>
          <span className={styles.externalBadge}>{t('player.externalBadge')}</span>
          <a href="https://api.codespecters.com/" target="_blank" rel="noreferrer noopener" className={styles.link}>
            {t('player.externalInfo')}
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      </div>

      <p className={styles.disclosure} data-testid="external-disclosure">
        {t('player.externalDisclosure')}
      </p>
    </section>
  )
}
