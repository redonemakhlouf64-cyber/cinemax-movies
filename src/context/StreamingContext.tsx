import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { StreamingCatalog, StreamingProvider, TitlePlayback } from '../services/streaming/types'
import { getStreamingCatalog, isWatchable } from '../services/streaming/availability-service'
import { registerProviders } from '../services/streaming/provider-registry'
import { resolvePlayback, type ResolvedPlayback } from '../services/streaming/playback-resolver'

interface StreamingContextValue {
  catalog: StreamingCatalog | null
  loading: boolean
  error: string | null
  providers: Map<string, StreamingProvider>
  getTitlePlayback: (titleId: string) => TitlePlayback | null
  isWatchable: (titleId: string) => boolean
  resolve: (titleId: string) => ResolvedPlayback | null
  reload: () => void
}

const StreamingContext = createContext<StreamingContextValue | null>(null)

export function StreamingProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<StreamingCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    getStreamingCatalog()
      .then((data) => {
        if (!active) return
        registerProviders(data.providers)
        setCatalog(data)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setError(reason instanceof Error ? reason.message : String(reason))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const providers = useMemo(() => new Map((catalog?.providers ?? []).map((provider) => [provider.id, provider])), [catalog])
  const getTitle = useCallback((titleId: string) => catalog?.titles[titleId] ?? null, [catalog])
  const watchable = useCallback((titleId: string) => isWatchable(catalog, titleId), [catalog])
  const resolve = useCallback((titleId: string) => resolvePlayback(catalog?.titles[titleId] ?? null, providers), [catalog, providers])
  const reload = useCallback(() => setReloadKey((value) => value + 1), [])

  const value = useMemo(
    () => ({ catalog, loading, error, providers, getTitlePlayback: getTitle, isWatchable: watchable, resolve, reload }),
    [catalog, loading, error, providers, getTitle, watchable, resolve, reload],
  )
  return <StreamingContext.Provider value={value}>{children}</StreamingContext.Provider>
}

export function useStreaming(): StreamingContextValue {
  const context = useContext(StreamingContext)
  if (!context) throw new Error('useStreaming must be used inside StreamingProvider')
  return context
}
