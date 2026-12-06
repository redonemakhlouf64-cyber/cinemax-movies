import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { PlayerPreferences, PlaybackProgress } from '../services/streaming/types'
import { useAuth } from './AuthContext'
import {
  clearRemoteProgress,
  deleteRemoteProgress,
  fetchProgress,
  saveRemoteProgress,
  UserDataError,
} from '../services/user-data'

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

type SyncState = 'local' | 'loading' | 'synced' | 'error'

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

function keyOf(titleId: string, sourceId: string): string {
  return `${titleId}:${sourceId}`
}

function messageOf(reason: unknown): string {
  if (reason instanceof UserDataError) return reason.message
  return reason instanceof Error ? reason.message : 'Playback progress could not be synced.'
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
  signedIn: boolean
  syncState: SyncState
  syncError: string | null
}

const PlaybackContext = createContext<PlaybackContextValue | null>(null)

export function PlaybackProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [localProgress, setLocalProgress] = useState<Record<string, PlaybackProgress>>(readProgress)
  const [remoteProgress, setRemoteProgress] = useState<Record<string, PlaybackProgress> | null>(null)
  const [preferences, setPreferencesState] = useState<PlayerPreferences>(readPreferences)
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(readRecent)
  const [syncState, setSyncState] = useState<SyncState>('local')
  const [syncError, setSyncError] = useState<string | null>(null)
  const localProgressRef = useRef(localProgress)

  useEffect(() => {
    localProgressRef.current = localProgress
  }, [localProgress])

  useEffect(() => {
    if (!user) {
      setRemoteProgress(null)
      setSyncState('local')
      setSyncError(null)
      return
    }

    let active = true
    setSyncState('loading')
    setSyncError(null)

    fetchProgress(user.id)
      .then(async (rows) => {
        if (!active) return
        const remote = Object.fromEntries(rows.map((entry) => [keyOf(entry.titleId, entry.sourceId), entry]))
        const local = localProgressRef.current
        const merged = { ...remote }
        const imports: Promise<void>[] = []
        for (const [key, entry] of Object.entries(local)) {
          const existing = remote[key]
          if (!existing || existing.updatedAt < entry.updatedAt) {
            merged[key] = entry
            imports.push(saveRemoteProgress(user.id, entry))
          }
        }
        const results = await Promise.allSettled(imports)
        if (!active) return
        setRemoteProgress(merged)
        // Mirror the account into the browser copy so signing out keeps the
        // last known history and deleted entries are not re-imported later.
        setLocalProgress(merged)
        const failed = results.find((result) => result.status === 'rejected')
        if (failed?.status === 'rejected') {
          setSyncError(messageOf(failed.reason))
          setSyncState('error')
        } else {
          setSyncState('synced')
        }
      })
      .catch((reason: unknown) => {
        if (!active) return
        setSyncError(messageOf(reason))
        setSyncState('error')
      })

    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(localProgress))
    } catch {
      /* storage unavailable */
    }
  }, [localProgress])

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

  const progress = user ? remoteProgress ?? localProgress : localProgress

  const writeRemote = useCallback(
    (entry: PlaybackProgress) => {
      if (!user) return
      const key = keyOf(entry.titleId, entry.sourceId)
      setRemoteProgress((current) => ({ ...(current ?? {}), [key]: entry }))
      setLocalProgress((current) => ({ ...current, [key]: entry }))
      saveRemoteProgress(user.id, entry).then(
        () => setSyncState('synced'),
        (reason: unknown) => {
          setSyncError(messageOf(reason))
          setSyncState('error')
        },
      )
    },
    [user],
  )

  const saveProgress = useCallback(
    (entry: PlaybackProgress) => {
      if (user) {
        writeRemote(entry)
        return
      }
      setLocalProgress((current) => ({ ...current, [keyOf(entry.titleId, entry.sourceId)]: entry }))
    },
    [user, writeRemote],
  )

  const getProgress = useCallback(
    (titleId: string, sourceId: string) => progress[keyOf(titleId, sourceId)] ?? null,
    [progress],
  )

  const markComplete = useCallback(
    (titleId: string, sourceId: string) => {
      const key = keyOf(titleId, sourceId)
      if (user) {
        const currentEntry = progress[key]
        if (!currentEntry) return
        const nextEntry: PlaybackProgress = { ...currentEntry, completed: true, updatedAt: new Date().toISOString() }
        setRemoteProgress((current) => ({ ...(current ?? {}), [key]: nextEntry }))
        setLocalProgress((current) => ({ ...current, [key]: nextEntry }))
        saveRemoteProgress(user.id, nextEntry).then(
          () => setSyncState('synced'),
          (reason: unknown) => {
            setSyncError(messageOf(reason))
            setSyncState('error')
          },
        )
        return
      }
      setLocalProgress((current) => {
        const entry = current[key]
        if (!entry) return current
        return { ...current, [key]: { ...entry, completed: true, updatedAt: new Date().toISOString() } }
      })
    },
    [user, progress],
  )

  const removeProgress = useCallback(
    (key: string) => {
      const [titleId, sourceId] = key.split(':')
      if (user) {
        const previousRemote = remoteProgress ?? {}
        const previousLocal = localProgress
        setRemoteProgress((current) => {
          const next = { ...(current ?? {}) }
          delete next[key]
          return next
        })
        setLocalProgress((current) => {
          const next = { ...current }
          delete next[key]
          return next
        })
        deleteRemoteProgress(user.id, titleId, sourceId).catch((reason: unknown) => {
          setSyncError(messageOf(reason))
          setSyncState('error')
          setRemoteProgress(previousRemote)
          setLocalProgress(previousLocal)
        })
        return
      }
      setLocalProgress((current) => {
        const next = { ...current }
        delete next[key]
        return next
      })
    },
    [user, remoteProgress, localProgress],
  )

  const clearProgress = useCallback(() => {
    if (user) {
      const previousRemote = remoteProgress ?? {}
      const previousLocal = localProgress
      setRemoteProgress({})
      setLocalProgress({})
      clearRemoteProgress(user.id).catch((reason: unknown) => {
        setSyncError(messageOf(reason))
        setSyncState('error')
        setRemoteProgress(previousRemote)
        setLocalProgress(previousLocal)
      })
      return
    }
    setLocalProgress({})
  }, [user, remoteProgress, localProgress])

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
      signedIn: Boolean(user),
      syncState,
      syncError,
    }),
    [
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
      user,
      syncState,
      syncError,
    ],
  )
  return <PlaybackContext.Provider value={value}>{children}</PlaybackContext.Provider>
}

export function usePlayback(): PlaybackContextValue {
  const context = useContext(PlaybackContext)
  if (!context) throw new Error('usePlayback must be used inside PlaybackProvider')
  return context
}
