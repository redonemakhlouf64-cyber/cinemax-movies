import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { PlayerPreferences, PlaybackProgress } from '../services/streaming/types'

const PROGRESS_KEY = 'cinemax-playback-progress-v1'
const PREFERENCES_KEY = 'cinemax-player-preferences-v1'
const RECENT_KEY = 'cinemax-recently-viewed-v1'

export const DEFAULT_PREFERENCES: PlayerPreferences = {
  volume: 1,
  muted: false,
  rate: 1,
  preferredAudio: 'original',
  subtitles: {
    enabled: true,
    language: 'ar',
    delay: 0,
    fontSize: 'medium',
    color: '#F5F3EE',
    background: 0.72,
    position: 'bottom',
  },
}

function readProgress(): Record<string, PlaybackProgress> {
  try {
    const parsed = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function readPreferences(): PlayerPreferences {
  try {
    const parsed = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null')
    if (!parsed) return DEFAULT_PREFERENCES
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      subtitles: { ...DEFAULT_PREFERENCES.subtitles, ...(parsed.subtitles ?? {}) },
    }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

function readRecent(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : []
  } catch {
    return []
  }
}

interface PlaybackContextValue {
  progress: Record<string, PlaybackProgress>
  continueWatching: PlaybackProgress[]
  recentlyViewed: string[]
  preferences: PlayerPreferences
  saveProgress: (entry: PlaybackProgress) => void
  getProgress: (titleId: string, sourceId: string) => PlaybackProgress | null
  markComplete: (titleId: string, sourceId: string) => void
  removeProgress: (key: string) => void
  clearProgress: () => void
  markViewed: (titleId: string) => void
  setPreferences: (next: PlayerPreferences | ((current: PlayerPreferences) => PlayerPreferences)) => void
}

const PlaybackContext = createContext<PlaybackContextValue | null>(null)

export function PlaybackProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Record<string, PlaybackProgress>>(readProgress)
  const [preferences, setPreferencesState] = useState<PlayerPreferences>(readPreferences)
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(readRecent)

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress))
    } catch {
      /* storage unavailable */
    }
  }, [progress])

  useEffect(() => {
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences))
    } catch {
      /* storage unavailable */
    }
  }, [preferences])

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recentlyViewed))
    } catch {
      /* storage unavailable */
    }
  }, [recentlyViewed])

  const saveProgress = useCallback((entry: PlaybackProgress) => {
    setProgress((current) => ({ ...current, [`${entry.titleId}:${entry.sourceId}`]: entry }))
  }, [])

  const getProgress = useCallback(
    (titleId: string, sourceId: string) => progress[`${titleId}:${sourceId}`] ?? null,
    [progress],
  )

  const markComplete = useCallback((titleId: string, sourceId: string) => {
    setProgress((current) => {
      const key = `${titleId}:${sourceId}`
      const entry = current[key]
      if (!entry) return current
      return { ...current, [key]: { ...entry, completed: true, updatedAt: new Date().toISOString() } }
    })
  }, [])

  const removeProgress = useCallback((key: string) => {
    setProgress((current) => {
      const next = { ...current }
      delete next[key]
      return next
    })
  }, [])

  const clearProgress = useCallback(() => setProgress({}), [])

  const markViewed = useCallback((titleId: string) => {
    setRecentlyViewed((current) => [titleId, ...current.filter((id) => id !== titleId)].slice(0, 24))
  }, [])

  const setPreferences = useCallback((next: PlayerPreferences | ((current: PlayerPreferences) => PlayerPreferences)) => {
    setPreferencesState((current) => (typeof next === 'function' ? next(current) : next))
  }, [])

  const continueWatching = useMemo(
    () =>
      Object.values(progress)
        .filter((entry) => !entry.completed && entry.position > 5 && (entry.duration === 0 || entry.position < entry.duration * 0.96))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 20),
    [progress],
  )

  const value = useMemo(
    () => ({
      progress,
      continueWatching,
      recentlyViewed,
      preferences,
      saveProgress,
      getProgress,
      markComplete,
      removeProgress,
      clearProgress,
      markViewed,
      setPreferences,
    }),
    [progress, continueWatching, recentlyViewed, preferences, saveProgress, getProgress, markComplete, removeProgress, clearProgress, markViewed, setPreferences],
  )
  return <PlaybackContext.Provider value={value}>{children}</PlaybackContext.Provider>
}

export function usePlayback(): PlaybackContextValue {
  const context = useContext(PlaybackContext)
  if (!context) throw new Error('usePlayback must be used inside PlaybackProvider')
  return context
}
