import type { PlaybackSource } from './streaming/types'

const DATA_ROOT = `${import.meta.env.BASE_URL}data/`
let cache: Promise<Record<string, PlaybackSource[]>> | null = null

export interface EpisodeSourceRegistry {
  version: number
  generatedAt: string
  policy: string
  sources: Record<string, PlaybackSource[]>
}

/**
 * Registry key: `${titleId}:${episodeId}`. The episode id is the stable IMDb
 * identifier already present in the catalogue shards, so the key does not
 * change if episode numbering is corrected later.
 *
 * A source is only usable when it is a native, HTTPS video that is explicitly
 * authorised for internal playback. Everything else is ignored rather than
 * shown as playable.
 */
export function isUsableEpisodeSource(source: PlaybackSource | null | undefined): source is PlaybackSource {
  if (!source || typeof source !== 'object') return false
  if (typeof source.id !== 'string' || !source.id.trim()) return false
  if (source.type !== 'native-video') return false
  if (typeof source.url !== 'string' || !/^https:\/\//i.test(source.url)) return false
  if (typeof source.mimeType !== 'string' || !source.mimeType.startsWith('video/')) return false
  if (source.status !== 'INTERNAL_PLAYBACK_ALLOWED') return false
  if (source.authorization !== 'INTERNAL_PLAYBACK_ALLOWED') return false
  if (typeof source.license !== 'string' || !source.license.trim()) return false
  if (typeof source.providerId !== 'string' || !source.providerId.trim()) return false
  return true
}

export function episodeSourceKey(titleId: string, episodeId: string): string {
  return `${titleId}:${episodeId}`
}

export async function getEpisodeSourceRegistry(): Promise<Record<string, PlaybackSource[]>> {
  if (!cache) {
    cache = fetch(`${DATA_ROOT}streaming/episode-sources.json`, { headers: { Accept: 'application/json' } })
      .then(async (res) => {
        if (!res.ok) return {}
        const data = (await res.json()) as Partial<EpisodeSourceRegistry> | Record<string, PlaybackSource[]> | null
        if (!data || typeof data !== 'object') return {}
        const raw = 'sources' in data && data.sources && typeof data.sources === 'object'
          ? data.sources
          : (data as Record<string, PlaybackSource[]>)
        const usable: Record<string, PlaybackSource[]> = {}
        for (const [key, value] of Object.entries(raw)) {
          if (!Array.isArray(value)) continue
          const sources = value.filter(isUsableEpisodeSource)
          if (sources.length) usable[key] = sources
        }
        return usable
      })
      .catch(() => ({}))
  }
  return cache
}

export async function getEpisodeSources(titleId: string, episodeId: string): Promise<PlaybackSource[]> {
  const registry = await getEpisodeSourceRegistry()
  return registry[episodeSourceKey(titleId, episodeId)] ?? []
}
