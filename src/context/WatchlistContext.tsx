import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { TitleSummary } from '../types'

interface WatchlistContextValue {
  items: TitleSummary[]
  has: (id: string) => boolean
  toggle: (item: TitleSummary) => void
  remove: (id: string) => void
  clear: () => void
}

const WatchlistContext = createContext<WatchlistContextValue | null>(null)
const STORAGE_KEY = 'cinemax-watchlist-v1'

function read(): TitleSummary[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.id === 'string') : []
  } catch {
    return []
  }
}

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<TitleSummary[]>(read)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      /* storage can be unavailable */
    }
  }, [items])

  const has = useCallback((id: string) => items.some((item) => item.id === id), [items])
  const toggle = useCallback((item: TitleSummary) => {
    setItems((current) => {
      if (current.some((entry) => entry.id === item.id)) return current.filter((entry) => entry.id !== item.id)
      return [{ ...item }, ...current]
    })
  }, [])
  const remove = useCallback((id: string) => setItems((current) => current.filter((entry) => entry.id !== id)), [])
  const clear = useCallback(() => setItems([]), [])

  const value = useMemo(() => ({ items, has, toggle, remove, clear }), [items, has, toggle, remove, clear])
  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>
}

export function useWatchlist(): WatchlistContextValue {
  const ctx = useContext(WatchlistContext)
  if (!ctx) throw new Error('useWatchlist must be used inside WatchlistProvider')
  return ctx
}
