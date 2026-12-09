import { normalizeBaseUrl, isProviderKeyShape } from './embed'
import type { NexStreamConfig, NexStreamConfigState } from './types'

const CONFIG_PATH = `${import.meta.env.BASE_URL}data/providers/nexstream.json`
let cached: Promise<NexStreamConfigState> | null = null

function failure(message: string): NexStreamConfigState {
  return { status: 'error', config: null, error: message }
}

/** Pure parser, exported so tests do not need a live provider. */
export function parseNexStreamConfig(raw: unknown): NexStreamConfigState {
  if (!raw || typeof raw !== 'object') {
    return { status: 'unconfigured', config: null }
  }
  const value = raw as Record<string, unknown>
  if (value.enabled !== true) {
    return { status: 'unconfigured', config: null }
  }
  const apiKey = typeof value.apiKey === 'string' ? value.apiKey.trim() : ''
  if (!apiKey) return failure('NexStream is enabled but no API key was injected.')
  if (!isProviderKeyShape(apiKey)) return failure('NexStream API key does not match the documented shape.')
  let baseUrl: string
  try {
    baseUrl = normalizeBaseUrl(typeof value.baseUrl === 'string' ? value.baseUrl : undefined)
  } catch (error) {
    return failure(error instanceof Error ? error.message : 'NexStream base URL is invalid.')
  }
  const config: NexStreamConfig = {
    enabled: true,
    baseUrl,
    apiKey,
    generatedAt: typeof value.generatedAt === 'string' ? value.generatedAt : undefined,
    keyExposure: 'public-iframe-domain-locked',
  }
  return { status: 'ready', config }
}

/**
 * Loads the build-generated configuration lazily. The file is gitignored and
 * produced by scripts/configure-nexstream.mjs from a repository secret. It is
 * still publicly downloadable after deployment because the provider's iframe
 * URL requires the key in the browser. The provider documents the key as
 * domain-locked; see reports/AGENT4_TMDB_NEXSTREAM_SECURITY.md.
 */
export function loadNexStreamConfig(): Promise<NexStreamConfigState> {
  if (cached) return cached
  cached = fetch(CONFIG_PATH, { headers: { Accept: 'application/json' }, cache: 'no-cache' })
    .then(async (response) => {
      if (response.status === 404) return { status: 'unconfigured', config: null } satisfies NexStreamConfigState
      if (!response.ok) return failure(`NexStream configuration unavailable (${response.status}).`)
      const type = response.headers.get('content-type') ?? ''
      if (!type.includes('application/json')) {
        // Vite's SPA fallback returns index.html for a missing file in dev.
        return { status: 'unconfigured', config: null } satisfies NexStreamConfigState
      }
      let raw: unknown
      try {
        raw = await response.json()
      } catch {
        return failure('NexStream configuration is not valid JSON.')
      }
      return parseNexStreamConfig(raw)
    })
    .catch(() => failure('NexStream configuration could not be loaded.'))
  return cached
}

export function clearNexStreamConfigCache(): void {
  cached = null
}
