import type { MediaTitle, TitleSummary } from '../../../types'
import type { TmdbIdMapFile, TmdbIdRecord } from './types'

const MAP_PATH = `${import.meta.env.BASE_URL}data/providers/tmdb-ids.json`
let cached: Promise<Record<string, TmdbIdRecord>> | null = null

const EMPTY_MAP: Record<string, TmdbIdRecord> = {}

export function parseTmdbIdMap(raw: unknown): Record<string, TmdbIdRecord> {
  if (!raw || typeof raw !== 'object') return EMPTY_MAP
  const file = raw as Partial<TmdbIdMapFile>
  if (!file.titles || typeof file.titles !== 'object') return EMPTY_MAP
  const result: Record<string, TmdbIdRecord> = {}
  for (const [titleId, value] of Object.entries(file.titles)) {
    if (!value || typeof value !== 'object') continue
    const record = value as Partial<TmdbIdRecord>
    if (
      Number.isSafeInteger(record.tmdbId) &&
      (record.tmdbId ?? 0) > 0 &&
      (record.mediaType === 'movie' || record.mediaType === 'tv')
    ) {
      result[titleId] = {
        tmdbId: record.tmdbId as number,
        mediaType: record.mediaType,
        evidence: typeof record.evidence === 'string' ? record.evidence : undefined,
      }
    }
  }
  return result
}

/** Loads a small, lazily fetched map for titles whose source id is not a TMDB id. */
export function loadTmdbIdMap(): Promise<Record<string, TmdbIdRecord>> {
  if (cached) return cached
  cached = fetch(MAP_PATH, { headers: { Accept: 'application/json' } })
    .then(async (response) => {
      if (response.status === 404) return EMPTY_MAP
      if (!response.ok) return EMPTY_MAP
      const type = response.headers.get('content-type') ?? ''
      if (!type.includes('application/json')) return EMPTY_MAP
      return parseTmdbIdMap(await response.json())
    })
    .catch(() => EMPTY_MAP)
  return cached
}

export function clearTmdbIdMapCache(): void {
  cached = null
}

/**
 * TMDB-sourced movie records already carry their TMDB id in `sourceId`. Other
 * catalogue sources (TVmaze, AniList) must be mapped by the secure build job.
 * No title-name guess is made in the browser.
 */
export function resolveTitleTmdbId(
  title: Pick<MediaTitle, 'id' | 'type' | 'sourceId' | 'provenance'>,
  map: Record<string, TmdbIdRecord>,
): number | null {
  const mapped = map[title.id]
  if (mapped) {
    const expected = title.type === 'movie' ? 'movie' : 'tv'
    if (mapped.mediaType === expected) return mapped.tmdbId
  }
  if (title.type === 'movie' && title.provenance?.source === 'cinemax-movies-data') {
    const sourceId = title.sourceId?.trim() ?? ''
    if (/^\d+$/.test(sourceId)) {
      const value = Number(sourceId)
      if (Number.isSafeInteger(value) && value > 0) return value
    }
  }
  return null
}

export function isModerationApproved(title: Pick<TitleSummary, 'safety' | 'moderationStatus'>): boolean {
  return title.safety === 'SAFE' || title.moderationStatus === 'SAFE'
}

/**
 * External playback is only offered for records that are already approved by
 * the published catalogue's moderation pipeline. TMDB is metadata, not a
 * safety certification, and an iframe is not an internal source.
 */
export function isExternalPlaybackEligible(
  title: Pick<MediaTitle, 'type' | 'safety' | 'moderationStatus' | 'provenance'>,
): boolean {
  if (!isModerationApproved(title)) return false
  return title.type === 'movie' || title.type === 'series' || title.type === 'anime'
}
