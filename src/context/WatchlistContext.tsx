import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { TitleSummary } from '../types'

interface WatchlistContextValue {
  items: TitleSummary[]
  favorites: TitleSummary[]
  has: (id: string) => boolean
  hasFavorite: (id: string) => boolean
  toggle: (item: TitleSummary) => void
  toggleFavorite: (item: TitleSummary) => void
  remove: (id: string) => void
  clear: () => void
  clearFavorites: () => void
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

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<TitleSummary[]>(() => readList(STORAGE_KEY))
  const [favorites, setFavorites] = useState<TitleSummary[]>(() => readList(FAVORITES_KEY))

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      /* storage can be unavailable */
    }
  }, [items])

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites))
    } catch {
      /* storage can be unavailable */
    }
  }, [favorites])

  const has = useCallback((id: string) => items.some((item) => item.id === id), [items])
  const hasFavorite = useCallback((id: string) => favorites.some((item) => item.id === id), [favorites])
  const toggle = useCallback((item: TitleSummary) => {
    setItems((current) => {
      if (current.some((entry) => entry.id === item.id)) return current.filter((entry) => entry.id !== item.id)
      return [{ ...item }, ...current]
    })
  }, [])
  const toggleFavorite = useCallback((item: TitleSummary) => {
    setFavorites((current) => {
      if (current.some((entry) => entry.id === item.id)) return current.filter((entry) => entry.id !== item.id)
      return [{ ...item }, ...current]
    })
  }, [])
  const remove = useCallback((id: string) => setItems((current) => current.filter((entry) => entry.id !== id)), [])
  const clear = useCallback(() => setItems([]), [])
  const clearFavorites = useCallback(() => setFavorites([]), [])

  const value = useMemo(
    () => ({ items, favorites, has, hasFavorite, toggle, toggleFavorite, remove, clear, clearFavorites }),
    [items, favorites, has, hasFavorite, toggle, toggleFavorite, remove, clear, clearFavorites],
  )
  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>
}

export function useWatchlist(): WatchlistContextValue {
  const ctx = useContext(WatchlistContext)
  if (!ctx) throw new Error('useWatchlist must be used inside WatchlistProvider')
  return ctx
}
