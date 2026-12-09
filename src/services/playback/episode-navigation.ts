/**
 * Episode navigation helpers.
 *
 * They operate on the real `SeasonRecord[]` model and never invent episodes.
 * Current data has no per-episode synopsis, still, or air date, so
 * `missingEpisodeFields` reports those gaps instead of fabricating values.
 */
import type { EpisodeRecord, SeasonRecord } from '../../types'

export interface EpisodeRef {
  season: number
  index: number
  episode: EpisodeRecord
}

export interface AdjacentEpisodes {
  previous: EpisodeRef | null
  next: EpisodeRef | null
}

export function sortSeasons(seasons: SeasonRecord[] | null | undefined): SeasonRecord[] {
  return [...(seasons ?? [])]
    .filter((season) => Number.isFinite(season.season))
    .map((season) => ({
      ...season,
      episodes: [...(season.episodes ?? [])].filter((episode) => Boolean(episode?.id && episode?.title)),
    }))
    .sort((a, b) => a.season - b.season)
}

/** Flatten in season order, then in the curator's episode order. */
export function flattenEpisodes(seasons: SeasonRecord[] | null | undefined): EpisodeRef[] {
  return sortSeasons(seasons).flatMap((season) =>
    season.episodes.map((episode, index) => ({ season: season.season, index, episode })),
  )
}

export function locateEpisode(
  seasons: SeasonRecord[] | null | undefined,
  input: { season: number; episodeId?: string | null; episodeNumber?: number | null },
): EpisodeRef | null {
  const season = sortSeasons(seasons).find((entry) => entry.season === input.season)
  if (!season) return null
  let index = -1
  if (input.episodeId) index = season.episodes.findIndex((episode) => episode.id === input.episodeId)
  if (index < 0 && typeof input.episodeNumber === 'number') {
    index = season.episodes.findIndex((episode) => episode.number === input.episodeNumber)
  }
  if (index < 0) return null
  return { season: season.season, index, episode: season.episodes[index] }
}

function refKey(ref: EpisodeRef): string {
  return `${ref.season}:${ref.index}:${ref.episode.id}`
}

/** Previous/next across season boundaries. No skipping: availability is a separate concern. */
export function getAdjacentEpisodes(seasons: SeasonRecord[] | null | undefined, current: EpisodeRef | null): AdjacentEpisodes {
  if (!current) return { previous: null, next: null }
  const flat = flattenEpisodes(seasons)
  const index = flat.findIndex((entry) => refKey(entry) === refKey(current))
  if (index < 0) return { previous: null, next: null }
  return {
    previous: index > 0 ? flat[index - 1] : null,
    next: index < flat.length - 1 ? flat[index + 1] : null,
  }
}

/**
 * Autoplay target. Requires an explicit playability predicate, so an episode
 * with no verified internal source can never autoplay by default.
 */
export function getAutoplayTarget(
  seasons: SeasonRecord[] | null | undefined,
  current: EpisodeRef | null,
  options: { enabled: boolean; isPlayable: (episode: EpisodeRecord) => boolean },
): EpisodeRef | null {
  if (!options.enabled || !current) return null
  const flat = flattenEpisodes(seasons)
  const index = flat.findIndex((entry) => refKey(entry) === refKey(current))
  if (index < 0) return null
  for (let cursor = index + 1; cursor < flat.length; cursor += 1) {
    if (options.isPlayable(flat[cursor].episode)) return flat[cursor]
  }
  return null
}

export function seasonNumbers(seasons: SeasonRecord[] | null | undefined): number[] {
  return sortSeasons(seasons).map((season) => season.season)
}

/** "S5E1" when the season is known, otherwise "E1"; never "E—". */
export function episodeLabel(episode: EpisodeRecord, season?: number): string {
  const number = typeof episode.number === 'number' && episode.number >= 0 ? `E${String(episode.number).padStart(2, '0')}` : '—'
  return typeof season === 'number' ? `S${season}${number}` : number
}

export function episodeProgressKey(titleId: string, ref: EpisodeRef): string {
  return `${titleId}:${ref.season}:${ref.episode.id}`
}

/**
 * Canonical watch path for an episode. Numbered episodes use their number so
 * the route reads naturally; unnumbered specials fall back to the stable
 * episode id instead of inventing a number.
 */
export function episodeWatchPath(titleId: string, ref: Pick<EpisodeRef, 'season' | 'episode'>): string {
  const segment = typeof ref.episode.number === 'number'
    ? String(ref.episode.number)
    : encodeURIComponent(ref.episode.id)
  return `/watch/${encodeURIComponent(titleId)}/season/${ref.season}/episode/${segment}`
}

/** Fields the current data model cannot supply. Used by the UI/report, not rendered as fake values. */
export function missingEpisodeFields(episode: EpisodeRecord | null | undefined): string[] {
  if (!episode) return ['episode']
  const missing: string[] = []
  if (!episode.title?.trim()) missing.push('title')
  if (typeof episode.number !== 'number') missing.push('number')
  if (typeof episode.year !== 'number') missing.push('airDate')
  if (typeof episode.runtime !== 'number') missing.push('runtime')
  if (typeof episode.rating !== 'number') missing.push('rating')
  // The model itself has no synopsis/still fields yet.
  missing.push('synopsis', 'still')
  return missing
}
