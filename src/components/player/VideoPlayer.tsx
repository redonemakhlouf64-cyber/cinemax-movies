import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  Captions,
  Check,
  ChevronDown,
  Gauge,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { MediaTitle } from '../../types'
import type { PlaybackSource, SubtitleTrack } from '../../services/streaming/types'
import { usePlayback } from '../../context/PlaybackContext'
import { sourceLabel } from '../../services/streaming/media-compatibility'
import { handlePlaybackError, type PlaybackFailure } from '../../services/streaming/playback-error-handler'
import { createPlaybackSession, transitionSession } from '../../services/streaming/playback-session'
import {
  compareResolutionClaim,
  formatResolution,
  resolutionFromVideoElement,
  type ResolutionInfo,
} from '../../services/playback/resolution'
import { findActiveCue, subtitleDirection, usableSubtitleTracks, validateVtt } from '../../services/playback/subtitles'
import { createProgressEntry, resumeDecision, shouldPersistProgress, shouldWriteProgress } from '../../services/playback/progress'
import type { SubtitleCue } from '../../services/playback/subtitles'
import styles from './VideoPlayer.module.css'

export interface EpisodePlaybackIdentity {
  id: string
  label?: string
  seasonNumber?: number
  episodeNumber?: number
  title?: string
}

interface VideoPlayerProps {
  title: MediaTitle
  sources: PlaybackSource[]
  initialSourceId?: string
  autoPlay?: boolean
  /** When set, progress is stored against the episode instead of the series/movie. */
  episode?: EpisodePlaybackIdentity
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = total % 60
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}` : `${minutes}:${String(rest).padStart(2, '0')}`
}

export function VideoPlayer({ title, sources, initialSourceId, autoPlay = false, episode }: VideoPlayerProps) {
  const { preferences, setPreferences, getProgress, saveProgress, markComplete, removeProgress } = usePlayback()
  const getProgressRef = useRef(getProgress)
  useEffect(() => { getProgressRef.current = getProgress }, [getProgress])
  const [sourceId, setSourceId] = useState(initialSourceId && sources.some((source) => source.id === initialSourceId) ? initialSourceId : sources[0]?.id ?? '')
  const source = sources.find((entry) => entry.id === sourceId) ?? sources[0]
  // Progress keys stay unique per episode without changing the source itself.
  const progressSourceId = episode ? `${source?.id ?? ''}:${episode.id}` : source?.id ?? ''
  const containerRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const resumeRef = useRef(0)
  const lastSavedRef = useRef<{ position: number; at: number } | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(preferences.volume)
  const [muted, setMuted] = useState(preferences.muted)
  const [rate, setRate] = useState(preferences.rate)
  const [fullscreen, setFullscreen] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [captionMenuOpen, setCaptionMenuOpen] = useState(false)
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false)
  const [failure, setFailure] = useState<PlaybackFailure | null>(null)
  const [retryKey, setRetryKey] = useState(0)
  const [cues, setCues] = useState<SubtitleCue[]>([])
  const [activeCue, setActiveCue] = useState<SubtitleCue | null>(null)
  const [subtitleStatus, setSubtitleStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [resumeNotice, setResumeNotice] = useState('')
  const [resumeAvailable, setResumeAvailable] = useState(false)
  const [resolution, setResolution] = useState<ResolutionInfo>(() => resolutionFromVideoElement(null))
  const [sessionState, setSessionState] = useState<'idle' | 'loading' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error'>('idle')

  const session = useMemo(() => (source ? createPlaybackSession(title.id, source) : null), [source, title.id])

  const subtitleTracks = useMemo(() => usableSubtitleTracks(source?.subtitles), [source])
  const selectedTrack = useMemo<SubtitleTrack | null>(() => {
    if (!preferences.subtitles.enabled || !subtitleTracks.length) return null
    return (
      subtitleTracks.find((track) => track.language === preferences.subtitles.language) ??
      subtitleTracks.find((track) => track.language === 'en') ??
      subtitleTracks[0]
    )
  }, [preferences.subtitles.enabled, preferences.subtitles.language, subtitleTracks])

  useEffect(() => {
    const previous = getProgressRef.current(title.id, progressSourceId)
    const decision = resumeDecision(previous)
    resumeRef.current = decision.action === 'resume' ? decision.position : 0
    lastSavedRef.current = null
    setResumeAvailable(false)
    setResumeNotice('')
    setCurrent(0)
    setDuration(source?.durationSeconds ?? 0)
    setReady(false)
    setFailure(null)
    setBuffering(false)
    setPlaying(false)
    setActiveCue(null)
    setResolution(resolutionFromVideoElement(null))
    setSessionState('loading')
  }, [source?.id, source?.durationSeconds, title.id, progressSourceId])

  useEffect(() => {
    if (!source) return
    const video = videoRef.current
    if (!video) return
    video.load()
    if (autoPlay) {
      const promise = video.play()
      promise?.catch(() => {})
    }
  }, [source, retryKey, autoPlay])

  useEffect(() => {
    if (!selectedTrack) {
      setCues([])
      setActiveCue(null)
      setSubtitleStatus('idle')
      return
    }
    let active = true
    setSubtitleStatus('loading')
    const url = `${import.meta.env.BASE_URL}${selectedTrack.url.replace(/^\//, '')}`
    fetch(url, { headers: { Accept: 'text/vtt,text/plain' } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Subtitle ${response.status}`)
        return response.text()
      })
      .then((text) => {
        if (!active) return
        const validation = validateVtt(text)
        if (!validation.valid) {
          setCues([])
          setSubtitleStatus('error')
          return
        }
        setCues(validation.cues)
        setSubtitleStatus('ready')
      })
      .catch(() => {
        if (!active) return
        setCues([])
        setSubtitleStatus('error')
      })
    return () => {
      active = false
    }
  }, [selectedTrack])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.volume = volume
    video.muted = muted
    video.playbackRate = rate
  }, [volume, muted, rate, sourceId])

  useEffect(() => {
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => document.removeEventListener('fullscreenchange', onFullscreen)
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const sync = () => setResolution(resolutionFromVideoElement(video))
    video.addEventListener('resize', sync)
    video.addEventListener('loadeddata', sync)
    return () => {
      video.removeEventListener('resize', sync)
      video.removeEventListener('loadeddata', sync)
    }
  }, [sourceId, retryKey])

  const showControls = useCallback(() => {
    setControlsVisible(true)
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current)
    if (playing) {
      hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3200)
    }
  }, [playing])

  useEffect(() => {
    showControls()
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current)
    }
  }, [showControls, playing])

  const updateCue = useCallback(
    (time: number) => {
      const adjusted = time - preferences.subtitles.delay
      setActiveCue(findActiveCue(cues, adjusted))
    },
    [cues, preferences.subtitles.delay],
  )

  // A seek can fire `timeupdate` while the VTT is still downloading, which would
  // silently consume the cue. Re-sync whenever the cue list or delay changes so
  // the caption appears immediately, including while paused.
  useEffect(() => {
    if (!cues.length) {
      setActiveCue(null)
      return
    }
    updateCue(videoRef.current?.currentTime ?? 0)
  }, [updateCue, cues])

  const persist = useCallback(
    (position: number, complete = false) => {
      if (!source) return
      const total = duration || source.durationSeconds || 0
      if (!complete && !shouldPersistProgress(position, total)) return
      const entry = createProgressEntry({
        titleId: title.id,
        sourceId: progressSourceId,
        title: title.title,
        poster: title.poster,
        type: title.type,
        position: complete ? total || position : position,
        duration: total,
        ...(episode
          ? {
              episodeId: episode.id,
              ...(episode.label ? { episodeLabel: episode.label } : {}),
              ...(episode.seasonNumber !== undefined ? { seasonNumber: episode.seasonNumber } : {}),
              ...(episode.episodeNumber !== undefined ? { episodeNumber: episode.episodeNumber } : {}),
              ...(episode.title ? { episodeTitle: episode.title } : {}),
            }
          : {}),
        completed: complete,
      })
      if (entry) saveProgress(entry)
    },
    [duration, saveProgress, source, title.id, title.poster, title.title, title.type, progressSourceId, episode],
  )

  const togglePlay = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      const promise = video.play()
      promise?.catch(() => {})
    } else {
      video.pause()
    }
  }, [])

  const seek = (next: number) => {
    const video = videoRef.current
    if (!video) return
    const value = Math.max(0, Math.min(next, duration || video.duration || 0))
    video.currentTime = value
    setCurrent(value)
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    setPreferences((current) => ({ ...current, muted: next }))
  }

  const onVolume = (next: number) => {
    setVolume(next)
    setMuted(next === 0)
    setPreferences((current) => ({ ...current, volume: next, muted: next === 0 }))
  }

  const toggleFullscreen = async () => {
    const element = containerRef.current
    if (!element) return
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await element.requestFullscreen()
    } catch {
      /* fullscreen can be blocked */
    }
  }

  const retry = () => {
    setFailure(null)
    setRetryKey((value) => value + 1)
    setSessionState('loading')
  }

  const selectSubtitle = (language: string) => {
    setCaptionMenuOpen(false)
    setPreferences((current) => ({
      ...current,
      subtitles: { ...current.subtitles, enabled: language !== 'off', language: language === 'off' ? current.subtitles.language : language },
    }))
  }

  const chooseSource = (id: string) => {
    setSourceId(id)
    setSourceMenuOpen(false)
  }

  const startOver = () => {
    const video = videoRef.current
    if (video) video.currentTime = 0
    setCurrent(0)
    resumeRef.current = 0
    lastSavedRef.current = null
    setResumeAvailable(false)
    setResumeNotice('')
    if (source) removeProgress(`${title.id}:${progressSourceId}`)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
    const key = event.key.toLowerCase()
    if (key === ' ' || key === 'k') {
      event.preventDefault()
      togglePlay()
    } else if (key === 'arrowright') {
      event.preventDefault()
      seek(current + 5)
    } else if (key === 'arrowleft') {
      event.preventDefault()
      seek(current - 5)
    } else if (key === 'arrowup') {
      event.preventDefault()
      onVolume(Math.min(1, volume + 0.05))
    } else if (key === 'arrowdown') {
      event.preventDefault()
      onVolume(Math.max(0, volume - 0.05))
    } else if (key === 'f') {
      event.preventDefault()
      void toggleFullscreen()
    } else if (key === 'm') {
      event.preventDefault()
      toggleMute()
    } else if (key === 'c') {
      event.preventDefault()
      setPreferences((current) => ({ ...current, subtitles: { ...current.subtitles, enabled: !current.subtitles.enabled } }))
    } else if (key === 'escape') {
      setSettingsOpen(false)
      setCaptionMenuOpen(false)
      setSourceMenuOpen(false)
    }
  }

  if (!source || !session) {
    return <div className={styles.unavailable}>No verified internal playback source is available.</div>
  }

  const progressPercent = duration ? (current / duration) * 100 : 0
  const claim = compareResolutionClaim(source.quality, resolution)
  const resolutionDetail = resolution.isKnown
    ? claim.verdict === 'claim-exceeds-measurement'
      ? `Measured from this playback · publisher label “${source.quality}” does not match`
      : 'Measured from this playback'
    : 'The browser has not reported video dimensions'
  const captionStyle = {
    '--caption-size': preferences.subtitles.fontSize === 'small' ? '16px' : preferences.subtitles.fontSize === 'large' ? '28px' : preferences.subtitles.fontSize === 'xlarge' ? '36px' : '22px',
    '--caption-color': preferences.subtitles.color,
    '--caption-bg': `rgba(0, 0, 0, ${preferences.subtitles.background})`,
  } as CSSProperties

  return (
    <div
      ref={containerRef}
      className={`${styles.player} ${fullscreen ? styles.fullscreen : ''}`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseMove={showControls}
      onTouchStart={showControls}
      aria-label={`CINEMAX internal player: ${title.title}`}
      data-testid="internal-player"
      data-session-state={sessionState}
      data-subtitle-status={subtitleStatus}
      data-measured-resolution={resolution.label}
    >
      <video
        key={`${source.id}-${retryKey}`}
        ref={videoRef}
        className={styles.video}
        poster={title.backdrop ?? title.poster}
        preload="metadata"
        playsInline
        src={source.url}
        onLoadedMetadata={(event) => {
          const video = event.currentTarget
          setDuration(video.duration || source.durationSeconds || 0)
          setResolution(resolutionFromVideoElement(video))
          setReady(true)
          setSessionState(transitionSession(session, 'paused').state)
          if (resumeRef.current > 0) {
            video.currentTime = resumeRef.current
            setCurrent(resumeRef.current)
            setResumeAvailable(true)
            setResumeNotice(`Resumed at ${formatTime(resumeRef.current)}`)
          }
        }}
        onTimeUpdate={(event) => {
          const time = event.currentTarget.currentTime
          setCurrent(time)
          updateCue(time)
          const now = Date.now()
          if (shouldWriteProgress(lastSavedRef.current?.position ?? null, time, lastSavedRef.current?.at ?? null, now)) {
            persist(time)
            lastSavedRef.current = { position: time, at: now }
          }
        }}
        onSeeking={(event) => {
          // `currentTime` is already the seek target here. Updating the cue on
          // `seeking` (not only `seeked`) keeps captions in step with the
          // timeline immediately, even while a remote source re-buffers.
          const time = event.currentTarget.currentTime
          setCurrent(time)
          updateCue(time)
        }}
        onSeeked={(event) => {
          const time = event.currentTarget.currentTime
          setCurrent(time)
          updateCue(time)
        }}
        onPlay={() => {
          setPlaying(true)
          setSessionState(transitionSession(session, 'playing').state)
        }}
        onPause={() => {
          setPlaying(false)
          setSessionState(transitionSession(session, 'paused').state)
          const position = videoRef.current?.currentTime ?? current
          persist(position)
          lastSavedRef.current = { position, at: Date.now() }
        }}
        onWaiting={() => {
          setBuffering(true)
          setSessionState(transitionSession(session, 'buffering').state)
        }}
        onPlaying={() => {
          setBuffering(false)
          setReady(true)
          setSessionState(transitionSession(session, 'playing').state)
        }}
        onEnded={() => {
          setPlaying(false)
          setSessionState(transitionSession(session, 'ended').state)
          markComplete(title.id, progressSourceId)
          persist(duration, true)
        }}
        onError={(event) => {
          const failureValue = handlePlaybackError(event.currentTarget.error)
          setFailure(failureValue)
          setBuffering(false)
          setSessionState(transitionSession(session, 'error').state)
        }}
        onClick={togglePlay}
      />

      {ready && !playing && !buffering && !failure ? (
        <button type="button" className={styles.bigPlay} onClick={togglePlay} aria-label="Play">
          <Play size={32} fill="currentColor" aria-hidden="true" />
        </button>
      ) : null}

      {buffering && !failure ? (
        <div className={styles.status} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          Buffering
        </div>
      ) : null}

      {!ready && !failure ? (
        <div className={styles.status} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          Loading verified source
        </div>
      ) : null}

      {resumeNotice ? (
        <div className={styles.toast} role="status">
          <span>{resumeNotice}</span>
          {resumeAvailable ? (
            <button type="button" className={styles.toastAction} onClick={startOver}>
              Start over
            </button>
          ) : null}
        </div>
      ) : null}

      {activeCue ? (
        <div
          className={`${styles.caption} ${preferences.subtitles.position === 'top' ? styles.captionTop : ''}`}
          style={captionStyle}
          dir={selectedTrack ? subtitleDirection(selectedTrack) : 'auto'}
          data-testid="active-subtitle"
        >
          {activeCue.text}
        </div>
      ) : null}

      {failure ? (
        <div className={styles.error} role="alert">
          <strong>{failure.title}</strong>
          <p>{failure.message}</p>
          <div className={styles.errorActions}>
            {failure.retryable ? (
              <button type="button" className="btn btn--primary" onClick={retry}>
                <RotateCcw size={14} aria-hidden="true" /> Retry
              </button>
            ) : null}
            {sources.length > 1 ? (
              <button type="button" className="btn btn--quiet" onClick={() => setSourceMenuOpen(true)}>
                Choose another source
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className={`${styles.controls} ${controlsVisible || !playing ? styles.controlsVisible : ''}`} aria-hidden={!controlsVisible && playing}>
        <div className={styles.timelineRow}>
          <input
            className={styles.timeline}
            type="range"
            min={0}
            max={Math.max(duration, 1)}
            step={0.1}
            value={current}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Seek"
            style={{ '--progress': `${progressPercent}%` } as CSSProperties}
          />
        </div>
        <div className={styles.controlRow}>
          <button type="button" className={styles.control} onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
          </button>
          <div className={styles.volumeGroup}>
            <button type="button" className={styles.control} onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>
              {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(event) => onVolume(Number(event.target.value))}
              aria-label="Volume"
              className={styles.volume}
            />
          </div>
          <span className={styles.time}>
            {formatTime(current)} <span aria-hidden="true">/</span> {formatTime(duration)}
          </span>
          <div className={styles.spacer} />
          {subtitleTracks.length ? (
            <div className={styles.menuWrap}>
              <button
                type="button"
                className={`${styles.control} ${preferences.subtitles.enabled ? styles.controlActive : ''}`}
                onClick={() => {
                  setCaptionMenuOpen((value) => !value)
                  setSourceMenuOpen(false)
                  setSettingsOpen(false)
                }}
                aria-expanded={captionMenuOpen}
                aria-label="Subtitles"
              >
                <Captions size={19} />
              </button>
              {captionMenuOpen ? (
                <div className={styles.menu} role="menu" aria-label="Subtitle languages">
                  <p className={styles.menuTitle}>Subtitles</p>
                  <button type="button" className={styles.menuItem} onClick={() => selectSubtitle('off')} role="menuitemradio" aria-checked={!preferences.subtitles.enabled}>
                    <span>Off</span>
                    {!preferences.subtitles.enabled ? <Check size={14} /> : null}
                  </button>
                  {subtitleTracks.map((track) => (
                    <button
                      key={track.id}
                      type="button"
                      className={styles.menuItem}
                      onClick={() => selectSubtitle(track.language)}
                      role="menuitemradio"
                      aria-checked={preferences.subtitles.enabled && selectedTrack?.id === track.id}
                    >
                      <span dir={track.rtl ? 'rtl' : 'ltr'}>{track.label}</span>
                      {preferences.subtitles.enabled && selectedTrack?.id === track.id ? <Check size={14} /> : null}
                    </button>
                  ))}
                  <button type="button" className={styles.menuItem} onClick={() => setSettingsOpen(true)} role="menuitem">
                    <span>Subtitle appearance</span>
                    <Settings size={13} />
                  </button>
                  <p className={styles.menuNote}>{subtitleStatus === 'error' ? 'Subtitle file could not be loaded.' : `${cues.length} verified cues · ${selectedTrack?.source ?? ''}`}</p>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className={styles.menuWrap}>
            <button
              type="button"
              className={styles.control}
              onClick={() => {
                setSettingsOpen((value) => !value)
                setCaptionMenuOpen(false)
                setSourceMenuOpen(false)
              }}
              aria-expanded={settingsOpen}
              aria-label="Player settings"
            >
              <Settings size={18} />
            </button>
            {settingsOpen ? (
              <div className={styles.settings} role="dialog" aria-label="Player settings">
                <p className={styles.menuTitle}>Playback</p>
                <label className={styles.settingRow}>
                  <span><Gauge size={14} /> Speed</span>
                  <select
                    value={rate}
                    onChange={(event) => {
                      const next = Number(event.target.value)
                      setRate(next)
                      setPreferences((current) => ({ ...current, rate: next }))
                    }}
                    aria-label="Playback speed"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
                      <option key={value} value={value}>{value}×</option>
                    ))}
                  </select>
                </label>
                <p className={styles.menuTitle}>Subtitles</p>
                <label className={styles.settingRow}>
                  <span>Size</span>
                  <select
                    value={preferences.subtitles.fontSize}
                    onChange={(event) =>
                      setPreferences((current) => ({
                        ...current,
                        subtitles: { ...current.subtitles, fontSize: event.target.value as typeof current.subtitles.fontSize },
                      }))
                    }
                    aria-label="Subtitle font size"
                  >
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                    <option value="xlarge">Extra large</option>
                  </select>
                </label>
                <label className={styles.settingRow}>
                  <span>Colour</span>
                  <input
                    type="color"
                    value={preferences.subtitles.color}
                    onChange={(event) =>
                      setPreferences((current) => ({ ...current, subtitles: { ...current.subtitles, color: event.target.value } }))
                    }
                    aria-label="Subtitle text colour"
                  />
                </label>
                <label className={styles.settingRow}>
                  <span>Background</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={preferences.subtitles.background}
                    onChange={(event) =>
                      setPreferences((current) => ({
                        ...current,
                        subtitles: { ...current.subtitles, background: Number(event.target.value) },
                      }))
                    }
                    aria-label="Subtitle background opacity"
                  />
                </label>
                <label className={styles.settingRow}>
                  <span>Delay</span>
                  <input
                    type="range"
                    min={-2}
                    max={5}
                    step={0.25}
                    value={preferences.subtitles.delay}
                    onChange={(event) =>
                      setPreferences((current) => ({
                        ...current,
                        subtitles: { ...current.subtitles, delay: Number(event.target.value) },
                      }))
                    }
                    aria-label="Subtitle delay"
                  />
                  <small>{preferences.subtitles.delay > 0 ? '+' : ''}{preferences.subtitles.delay}s</small>
                </label>
                <label className={styles.settingRow}>
                  <span>Position</span>
                  <select
                    value={preferences.subtitles.position}
                    onChange={(event) =>
                      setPreferences((current) => ({
                        ...current,
                        subtitles: { ...current.subtitles, position: event.target.value as 'bottom' | 'top' },
                      }))
                    }
                    aria-label="Subtitle position"
                  >
                    <option value="bottom">Bottom</option>
                    <option value="top">Top</option>
                  </select>
                </label>
                <div className={styles.audioInfo} data-testid="measured-resolution">
                  <span>Video</span>
                  <strong>{formatResolution(resolution, { dimensions: true })}</strong>
                  <small>{resolutionDetail}</small>
                </div>
                <div className={styles.audioInfo} data-testid="audio-info">
                  <span>Audio</span>
                  <strong>{source.audioTracks[0]?.label ?? 'Original audio'}</strong>
                  <small>{source.audioTracks.length > 1 ? `${source.audioTracks.length} published tracks · selectable only with a real per-track source` : 'One publisher audio track · switching unavailable'}</small>
                </div>
              </div>
            ) : null}
          </div>
          <div className={styles.menuWrap}>
            <button
              type="button"
              className={styles.control}
              onClick={() => {
                setSourceMenuOpen((value) => !value)
                setCaptionMenuOpen(false)
                setSettingsOpen(false)
              }}
              aria-expanded={sourceMenuOpen}
              aria-label="Video source"
            >
              <ChevronDown size={18} />
            </button>
            {sourceMenuOpen ? (
              <div className={styles.menu} role="menu" aria-label="Video sources">
                <p className={styles.menuTitle}>Verified sources</p>
                {sources.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={styles.menuItem}
                    onClick={() => chooseSource(entry.id)}
                    role="menuitemradio"
                    aria-checked={entry.id === source.id}
                  >
                    <span>
                      {entry.providerName}
                      <small>{sourceLabel(entry)} · {entry.jurisdiction}</small>
                    </span>
                    {entry.id === source.id ? <Check size={14} /> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <button type="button" className={styles.control} onClick={() => void toggleFullscreen()} aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
            {fullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        </div>
      </div>

      <div className={styles.attribution}>
        <span>{source.attribution}</span>
        <span>{source.license} · {source.jurisdiction}</span>
      </div>
    </div>
  )
}
