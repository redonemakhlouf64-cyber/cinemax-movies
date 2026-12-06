import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { TitleSummary } from '../types'
import { useAuth } from './AuthContext'
import {
  addToWatchlist,
  clearWatchlist,
  fetchWatchlist,
  removeFromWatchlist,
  UserDataError,
  type WatchlistKind,
} from '../services/user-data'

type SyncState = 'local' | 'loading' | 'synced' | 'error'

interface WatchlistContextValue {
  items: TitleSummary[]
  favorites: TitleSummary[]
  has: (id: string) => boolean
  hasFavorite: (id: string) => boolean
  toggle: (item: TitleSummary) => Promise<void>
  toggleFavorite: (item: TitleSummary) => Promise<void>
  remove: (id: string) => Promise<void>
  clear: () => Promise<void>
  clearFavorites: () => Promise<void>
  signedIn: boolean
  syncState: SyncState
  syncError: string | null
}

const WatchlistContext = createContext<WatchlistContextValue | null>(null)
const STORAGE_KEY = 'cinemax-watchlist-v1'
const FAVORITES_KEY = 'cinemax-favorites-v1'

function readList(key: string): TitleSummary[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.id === 'string') : []
  } catch {
    return []
  }
}

function writeList(key: string, items: TitleSummary[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items))
  } catch {
    /* storage can be unavailable */
  }
}

function mergeById(remote: TitleSummary[], local: TitleSummary[]): TitleSummary[] {
  const seen = new Set<string>()
  const merged: TitleSummary[] = []
  for (const item of [...local, ...remote]) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    merged.push(item)
  }
  return merged
}

function messageOf(reason: unknown): string {
  if (reason instanceof UserDataError) return reason.message
  return reason instanceof Error ? reason.message : 'Your account data could not be synced.'
}

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [localItems, setLocalItems] = useState<TitleSummary[]>(() => readList(STORAGE_KEY))
  const [localFavorites, setLocalFavorites] = useState<TitleSummary[]>(() => readList(FAVORITES_KEY))
  const [remoteItems, setRemoteItems] = useState<TitleSummary[] | null>(null)
  const [remoteFavorites, setRemoteFavorites] = useState<TitleSummary[] | null>(null)
  const [syncState, setSyncState] = useState<SyncState>('local')
  const [syncError, setSyncError] = useState<string | null>(null)
  const localItemsRef = useRef(localItems)
  const localFavoritesRef = useRef(localFavorites)

  useEffect(() => {
    localItemsRef.current = localItems
  }, [localItems])

  useEffect(() => {
    localFavoritesRef.current = localFavorites
  }, [localFavorites])

  useEffect(() => {
    writeList(STORAGE_KEY, localItems)
  }, [localItems])

  useEffect(() => {
    writeList(FAVORITES_KEY, localFavorites)
  }, [localFavorites])

  useEffect(() => {
    if (!user) {
      setRemoteItems(null)
      setRemoteFavorites(null)
      setSyncState('local')
      setSyncError(null)
      return
    }

    let active = true
    setSyncState('loading')
    setSyncError(null)

    Promise.all([fetchWatchlist(user.id, 'watchlist'), fetchWatchlist(user.id, 'favorite')])
      .then(async ([remoteW, remoteF]) => {
        if (!active) return
        const localW = localItemsRef.current
        const localF = localFavoritesRef.current
        const knownW = new Set(remoteW.map((item) => item.id))
        const knownF = new Set(remoteF.map((item) => item.id))
        const imports: Promise<void>[] = []
        for (const item of localW) {
          if (!knownW.has(item.id)) imports.push(addToWatchlist(user.id, item, 'watchlist'))
        }
        for (const item of localF) {
          if (!knownF.has(item.id)) imports.push(addToWatchlist(user.id, item, 'favorite'))
        }
        await Promise.allSettled(imports)
        if (!active) return
        const mergedW = mergeById(remoteW, localW)
        const mergedF = mergeById(remoteF, localF)
        setRemoteItems(mergedW)
        setRemoteFavorites(mergedF)
        // Keep the browser list as a mirror of the account so a later sign-out
        // still shows the last known library and removed titles cannot be
        // re-imported on the next sign-in.
        setLocalItems(mergedW)
        setLocalFavorites(mergedF)
        setSyncState('synced')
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

  const items = user ? remoteItems ?? localItems : localItems
  const favorites = user ? remoteFavorites ?? localFavorites : localFavorites

  const toggleKind = useCallback(
    async (item: TitleSummary, kind: WatchlistKind) => {
      const remote = kind === 'watchlist' ? remoteItems : remoteFavorites
      const local = kind === 'watchlist' ? localItems : localFavorites
      const source = user ? remote ?? local : local
      const exists = source.some((entry) => entry.id === item.id)
      const next = exists ? source.filter((entry) => entry.id !== item.id) : [{ ...item }, ...source]

      if (!user) {
        if (kind === 'watchlist') setLocalItems(next)
        else setLocalFavorites(next)
        return
      }

      if (kind === 'watchlist') {
        setRemoteItems(next)
        setLocalItems(next)
      } else {
        setRemoteFavorites(next)
        setLocalFavorites(next)
      }
      setSyncError(null)

      try {
        if (exists) await removeFromWatchlist(user.id, item.id, kind)
        else await addToWatchlist(user.id, item, kind)
        setSyncState('synced')
      } catch (reason) {
        if (kind === 'watchlist') {
          setRemoteItems(source)
          setLocalItems(source)
        } else {
          setRemoteFavorites(source)
          setLocalFavorites(source)
        }
        setSyncError(messageOf(reason))
        setSyncState('error')
      }
    },
    [user, remoteItems, remoteFavorites, localItems, localFavorites],
  )

  const toggle = useCallback((item: TitleSummary) => toggleKind(item, 'watchlist'), [toggleKind])
  const toggleFavorite = useCallback((item: TitleSummary) => toggleKind(item, 'favorite'), [toggleKind])

  const removeKind = useCallback(
    async (id: string, kind: WatchlistKind) => {
      const source = kind === 'watchlist' ? (user ? remoteItems ?? localItems : localItems) : (user ? remoteFavorites ?? localFavorites : localFavorites)
      const next = source.filter((entry) => entry.id !== id)
      if (!user) {
        if (kind === 'watchlist') setLocalItems(next)
        else setLocalFavorites(next)
        return
      }
      if (kind === 'watchlist') {
        setRemoteItems(next)
        setLocalItems(next)
      } else {
        setRemoteFavorites(next)
        setLocalFavorites(next)
      }
      try {
        await removeFromWatchlist(user.id, id, kind)
        setSyncState('synced')
      } catch (reason) {
        if (kind === 'watchlist') {
          setRemoteItems(source)
          setLocalItems(source)
        } else {
          setRemoteFavorites(source)
          setLocalFavorites(source)
        }
        setSyncError(messageOf(reason))
        setSyncState('error')
      }
    },
    [user, remoteItems, remoteFavorites, localItems, localFavorites],
  )

  const remove = useCallback((id: string) => removeKind(id, 'watchlist'), [removeKind])

  const clearKind = useCallback(
    async (kind: WatchlistKind) => {
      if (!user) {
        if (kind === 'watchlist') setLocalItems([])
        else setLocalFavorites([])
        return
      }
      const previous = kind === 'watchlist' ? remoteItems : remoteFavorites
      const previousLocal = kind === 'watchlist' ? localItems : localFavorites
      if (kind === 'watchlist') {
        setRemoteItems([])
        setLocalItems([])
      } else {
        setRemoteFavorites([])
        setLocalFavorites([])
      }
      try {
        await clearWatchlist(user.id, kind)
        setSyncState('synced')
      } catch (reason) {
        if (kind === 'watchlist') {
          setRemoteItems(previous ?? [])
          setLocalItems(previousLocal)
        } else {
          setRemoteFavorites(previous ?? [])
          setLocalFavorites(previousLocal)
        }
        setSyncError(messageOf(reason))
        setSyncState('error')
      }
    },
    [user, remoteItems, remoteFavorites, localItems, localFavorites],
  )

  const clear = useCallback(() => clearKind('watchlist'), [clearKind])
  const clearFavorites = useCallback(() => clearKind('favorite'), [clearKind])

  const has = useCallback((id: string) => items.some((item) => item.id === id), [items])
  const hasFavorite = useCallback((id: string) => favorites.some((item) => item.id === id), [favorites])

  const value = useMemo(
    () => ({
      items,
      favorites,
      has,
      hasFavorite,
      toggle,
      toggleFavorite,
      remove,
      clear,
      clearFavorites,
      signedIn: Boolean(user),
      syncState,
      syncError,
    }),
    [items, favorites, has, hasFavorite, toggle, toggleFavorite, remove, clear, clearFavorites, user, syncState, syncError],
  )
  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>
}

export function useWatchlist(): WatchlistContextValue {
  const ctx = useContext(WatchlistContext)
  if (!ctx) throw new Error('useWatchlist must be used inside WatchlistProvider')
  return ctx
}
