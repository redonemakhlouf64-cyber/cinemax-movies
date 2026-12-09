import {
  NEXSTREAM_PROVIDER_ID,
  NEXSTREAM_PROVIDER_NAME,
  buildEmbedTarget,
  normalizeBaseUrl,
} from './embed'
import type { NexStreamConfig, NexStreamEmbedTarget } from './types'

export interface NexStreamClient {
  readonly id: typeof NEXSTREAM_PROVIDER_ID
  readonly name: typeof NEXSTREAM_PROVIDER_NAME
  readonly baseUrl: string
  movie(tmdbId: number | string): NexStreamEmbedTarget
  episode(tmdbId: number | string, season: number | string, episode: number | string): NexStreamEmbedTarget
}

/**
 * Thin, typed adapter around the two documented embed routes. It intentionally
 * does not expose a catalogue, raw stream URL, or a "playback verified" claim:
 * NexStream is an iframe provider and the provider, not CINEMAX, controls the
 * media.
 */
export function createNexStreamClient(config: NexStreamConfig): NexStreamClient {
  const baseUrl = normalizeBaseUrl(config.baseUrl)
  return {
    id: NEXSTREAM_PROVIDER_ID,
    name: NEXSTREAM_PROVIDER_NAME,
    baseUrl,
    movie(tmdbId) {
      return buildEmbedTarget(config, 'movie', tmdbId)
    },
    episode(tmdbId, season, episode) {
      return buildEmbedTarget(config, 'tv', tmdbId, season, episode)
    },
  }
}
