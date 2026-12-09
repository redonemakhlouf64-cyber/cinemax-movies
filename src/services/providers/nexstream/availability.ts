import type { MediaTitle } from '../../../types'
import type { TmdbIdRecord } from '../tmdb/types'
import { isExternalPlaybackEligible, resolveTitleTmdbId } from '../tmdb/id-map'
import { buildEmbedTarget } from './embed'
import type { NexStreamConfig, NexStreamEmbedTarget } from './types'

/**
 * Resolves an external target only when the record is moderation-approved, a
 * real TMDB id exists, and (for TV) a concrete season/episode was supplied.
 * It never guesses an episode or invents a TMDB id.
 */
export function resolveExternalTarget(
  config: NexStreamConfig | null,
  title: Pick<MediaTitle, 'id' | 'type' | 'sourceId' | 'provenance' | 'safety' | 'moderationStatus'> | null,
  map: Record<string, TmdbIdRecord>,
  season?: number,
  episode?: number,
): NexStreamEmbedTarget | null {
  if (!config?.enabled || !title || !isExternalPlaybackEligible(title)) return null
  const tmdbId = resolveTitleTmdbId(title, map)
  if (!tmdbId) return null
  try {
    if (title.type === 'movie') return buildEmbedTarget(config, 'movie', tmdbId)
    if (season === undefined || episode === undefined) return null
    return buildEmbedTarget(config, 'tv', tmdbId, season, episode)
  } catch {
    return null
  }
}
