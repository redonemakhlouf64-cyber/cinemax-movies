import type { MediaTitle } from '../../types'

export interface TmdbTrailerRecord {
  key: string
  name: string
  language?: string
}

export interface TmdbProviderRecord {
  id: number
  name: string
  logoPath?: string
}

export interface TmdbWatchRegion {
  link?: string
  flatrate?: TmdbProviderRecord[]
  free?: TmdbProviderRecord[]
  ads?: TmdbProviderRecord[]
  rent?: TmdbProviderRecord[]
  buy?: TmdbProviderRecord[]
}

export interface TmdbEnrichmentRecord {
  tmdbId: number
  mediaType: 'movie' | 'tv'
  trailer?: TmdbTrailerRecord
  watch?: Record<string, TmdbWatchRegion>
  updatedAt?: string
}

export interface TmdbEnrichmentFile {
  version: number
  generatedAt: string
  method: string
  regions: string[]
  attribution: {
    tmdb: string
    justwatch: string
  }
  titles: Record<string, TmdbEnrichmentRecord>
}

export interface AniListTrailerRecord {
  anilistId: number
  key: string
  site: 'youtube'
}

export interface AniListTrailerFile {
  version: number
  generatedAt: string
  source: string
  sourceUrl: string
  method: string
  attribution: string
  titles: Record<string, AniListTrailerRecord>
}

export type WatchGroupKey = 'flatrate' | 'free' | 'ads' | 'rent' | 'buy'

export interface WatchGroup {
  key: WatchGroupKey
  providers: TmdbProviderRecord[]
}

export interface TitleTrailer {
  url: string
  source: 'TMDB' | 'AniList'
  name?: string
}

export interface TitleWatchAvailability {
  region: string
  link?: string
  groups: WatchGroup[]
  attribution: string
  updatedAt?: string
}

export interface TitleExtras {
  trailer: TitleTrailer | null
  watch: TitleWatchAvailability | null
  tmdbAttribution: string
}

const DATA_ROOT = `${import.meta.env.BASE_URL}data/providers/`
const YOUTUBE_KEY = /^[A-Za-z0-9_-]{11}$/
const PROVIDER_LOGO = /^\/[A-Za-z0-9._/-]+\.(?:jpg|jpeg|png|webp)$/i
const WATCH_HOSTS = new Set(['www.themoviedb.org', 'themoviedb.org', 'www.justwatch.com', 'justwatch.com'])
const WATCH_GROUPS: WatchGroupKey[] = ['flatrate', 'free', 'ads', 'rent', 'buy']
const FALLBACK_REGIONS = ['US', 'GB', 'EG', 'SA', 'AE']
const TMDB_ATTRIBUTION = 'This product uses the TMDB API but is not endorsed or certified by TMDB.'
const JUSTWATCH_ATTRIBUTION = 'Streaming availability data is powered by JustWatch and supplied through TMDB.'

const cache = new Map<string, Promise<unknown>>()

function fetchJson<T>(path: string): Promise<T | null> {
  const url = `${DATA_ROOT}${path}`
  if (!cache.has(url)) {
    const request = fetch(url, { headers: { Accept: 'application/json' } })
      .then(async (response) => {
        if (response.status === 404) return null
        if (!response.ok) throw new Error(`Failed to load ${path} (${response.status})`)
        return (await response.json()) as T
      })
    request.catch(() => cache.delete(url))
    cache.set(url, request)
  }
  return cache.get(url) as Promise<T | null>
}

function isYouTubeKey(value: unknown): value is string {
  return typeof value === 'string' && YOUTUBE_KEY.test(value)
}

function youtubeUrl(key: string): string | null {
  return isYouTubeKey(key) ? `https://www.youtube.com/watch?v=${key}` : null
}

function safeWatchLink(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return undefined
    if (!WATCH_HOSTS.has(url.hostname.toLowerCase())) return undefined
    return url.toString()
  } catch {
    return undefined
  }
}

export function providerLogoUrl(logoPath: string | undefined): string | undefined {
  if (!logoPath || !PROVIDER_LOGO.test(logoPath)) return undefined
  return `https://image.tmdb.org/t/p/w92${logoPath}`
}

function normalizeProviders(value: unknown): TmdbProviderRecord[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<number>()
  const providers: TmdbProviderRecord[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const provider = entry as Partial<TmdbProviderRecord>
    if (!Number.isSafeInteger(provider.id) || (provider.id ?? 0) <= 0 || seen.has(provider.id as number)) continue
    if (typeof provider.name !== 'string' || !provider.name.trim()) continue
    const logoPath = typeof provider.logoPath === 'string' && PROVIDER_LOGO.test(provider.logoPath) ? provider.logoPath : undefined
    seen.add(provider.id as number)
    providers.push({ id: provider.id as number, name: provider.name.trim(), ...(logoPath ? { logoPath } : {}) })
  }
  return providers
}

function regionCandidates(): string[] {
  const candidates: string[] = []
  if (typeof navigator !== 'undefined') {
    for (const language of [...(navigator.languages ?? []), navigator.language]) {
      if (!language) continue
      const parts = language.replace('_', '-').split('-')
      if (parts.length > 1 && /^[A-Za-z]{2}$/.test(parts[1])) candidates.push(parts[1].toUpperCase())
    }
  }
  candidates.push(...FALLBACK_REGIONS)
  return [...new Set(candidates)]
}

export function selectWatchAvailability(
  record: TmdbEnrichmentRecord | undefined,
  preferredRegions: string[] = regionCandidates(),
): TitleWatchAvailability | null {
  if (!record?.watch) return null
  const region = preferredRegions.find((candidate) => {
    const entry = record.watch?.[candidate]
    return entry && (safeWatchLink(entry.link) || WATCH_GROUPS.some((key) => normalizeProviders(entry[key]).length > 0))
  })
  if (!region) return null
  const entry = record.watch[region]
  const groups = WATCH_GROUPS
    .map((key) => ({ key, providers: normalizeProviders(entry[key]) }))
    .filter((group) => group.providers.length > 0)
  const link = safeWatchLink(entry.link)
  if (!link && groups.length === 0) return null
  return {
    region,
    ...(link ? { link } : {}),
    groups,
    attribution: JUSTWATCH_ATTRIBUTION,
    ...(record.updatedAt ? { updatedAt: record.updatedAt } : {}),
  }
}

function selectTrailer(
  titleId: string,
  tmdb: TmdbEnrichmentFile | null,
  anilist: AniListTrailerFile | null,
): TitleTrailer | null {
  const tmdbRecord = tmdb?.titles?.[titleId]
  if (tmdbRecord?.trailer && isYouTubeKey(tmdbRecord.trailer.key)) {
    return {
      url: youtubeUrl(tmdbRecord.trailer.key) as string,
      source: 'TMDB',
      ...(tmdbRecord.trailer.name ? { name: tmdbRecord.trailer.name } : {}),
    }
  }
  const anilistRecord = anilist?.titles?.[titleId]
  if (anilistRecord?.site === 'youtube' && isYouTubeKey(anilistRecord.key)) {
    return { url: youtubeUrl(anilistRecord.key) as string, source: 'AniList' }
  }
  return null
}

/**
 * Loads optional, pre-generated trailer and watch-provider extras. Both files
 * are public derived data. A missing file means "no verified data"; this
 * function never constructs a trailer id or a provider deep link.
 */
export async function loadTitleExtras(title: Pick<MediaTitle, 'id' | 'type'>): Promise<TitleExtras> {
  const [tmdb, anilist] = await Promise.all([
    fetchJson<TmdbEnrichmentFile>('tmdb-enrichment.json'),
    title.type === 'anime' ? fetchJson<AniListTrailerFile>('anilist-trailers.json') : Promise.resolve(null),
  ])
  const tmdbRecord = tmdb?.titles?.[title.id]
  return {
    trailer: selectTrailer(title.id, tmdb, anilist),
    watch: selectWatchAvailability(tmdbRecord),
    tmdbAttribution: tmdb?.attribution?.tmdb || TMDB_ATTRIBUTION,
  }
}
