import { useCallback, useEffect, useState } from 'react'
import { loadNexStreamConfig } from '../services/providers/nexstream/config'
import type { NexStreamConfig, NexStreamConfigStatus } from '../services/providers/nexstream/types'
import { loadTmdbIdMap } from '../services/providers/tmdb/id-map'
import type { TmdbIdRecord } from '../services/providers/tmdb/types'

interface NexStreamState {
  status: NexStreamConfigStatus
  config: NexStreamConfig | null
  idMap: Record<string, TmdbIdRecord>
  error?: string
  retry: () => void
}

export function useNexStream(): NexStreamState {
  const [status, setStatus] = useState<NexStreamConfigStatus>('loading')
  const [config, setConfig] = useState<NexStreamConfig | null>(null)
  const [idMap, setIdMap] = useState<Record<string, TmdbIdRecord>>({})
  const [error, setError] = useState<string | undefined>(undefined)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let active = true
    setStatus('loading')
    Promise.all([loadNexStreamConfig(), loadTmdbIdMap()])
      .then(([configState, map]) => {
        if (!active) return
        setIdMap(map)
        setConfig(configState.config)
        setStatus(configState.status)
        setError(configState.error)
      })
      .catch(() => {
        if (!active) return
        setStatus('error')
        setConfig(null)
        setError('Provider configuration could not be loaded.')
      })
    return () => {
      active = false
    }
  }, [nonce])

  const retry = useCallback(() => setNonce((value) => value + 1), [])

  return { status, config, idMap, error, retry }
}
