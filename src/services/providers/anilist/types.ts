/**
 * AniList GraphQL response shapes and CINEMAX-facing normalized shapes.
 *
 * These types describe only fields that were observed against the live
 * `https://graphql.anilist.co` endpoint. Nothing here is assumed: AniList is
 * queried directly, and fields the API does not expose are deliberately absent
 * rather than filled in with a plausible default.
 */

/** AniList `MediaFormat`. Observed values, not an exhaustive guess. */
export type AniListFormat =
  | 'TV'
  | 'TV_SHORT'
  | 'MOVIE'
  | 'SPECIAL'
  | 'OVA'
  | 'ONA'
  | 'MUSIC'
  | 'MANGA'
  | 'NOVEL'
  | 'ONE_SHOT'

export type AniListMediaStatus =
  | 'RELEASING'
  | 'FINISHED'
  | 'NOT_YET_RELEASED'
  | 'CANCELLED'
  | 'HIATUS'

export type AniListMediaType = 'ANIME' | 'MANGA'

export type AniListSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL'

/** Relation kinds observed from the live `relations` connection. */
export type AniListRelationType =
  | 'ADAPTATION'
  | 'PREQUEL'
  | 'SEQUEL'
  | 'SOURCE'
  | 'SIDE_STORY'
  | 'SPIN_OFF'
  | 'CHARACTER'
  | 'STORY'
  | 'CONTAINS'
  | 'OTHER'

export interface AniListTitle {
  romaji?: string | null
  english?: string | null
  native?: string | null
}

export interface AniListImageUrls {
  large?: string | null
  medium?: string | null
}

export interface AniListTrailer {
  id?: string | null
  site?: string | null
}

export interface AniListStudio {
  id: number
  name: string
}

export interface AniListRelationNode {
  id: number
  type: AniListMediaType
  title?: AniListTitle | null
}

export interface AniListRelationEdge {
  relationType?: AniListRelationType | null
  node?: AniListRelationNode | null
}

export interface AniListCharacterNode {
  id: number
  name?: { full?: string | null } | null
}

export interface AniListVoiceActor {
  id: number
  name?: { full?: string | null } | null
}

export interface AniListCharacterEdge {
  role?: 'MAIN' | 'SUPPORTING' | 'BACKGROUND' | null
  node?: AniListCharacterNode | null
  voiceActors?: AniListVoiceActor[] | null
}

export interface AniListStaffNode {
  id: number
  name?: { full?: string | null } | null
}

export interface AniListStaffEdge {
  role?: string | null
  node?: AniListStaffNode | null
}

/**
 * A single entry of `Media.streamingEpisodes`.
 *
 * IMPORTANT: this connection carries no episode number, no description and no
 * air date — only a display string and a thumbnail supplied by streaming
 * partners. It is therefore NOT used to establish episode numbering anywhere in
 * CINEMAX. See `src/services/providers/anilist/anime.ts`.
 */
export interface AniListStreamingEpisode {
  title?: string | null
  thumbnail?: string | null
  url?: string | null
  site?: string | null
}

export interface AniListMedia {
  id: number
  type?: AniListMediaType | null
  idMal?: number | null
  title?: AniListTitle | null
  synonyms?: string[] | null
  description?: string | null
  format?: AniListFormat | null
  status?: AniListMediaStatus | null
  episodes?: number | null
  duration?: number | null
  chapters?: number | null
  volumes?: number | null
  season?: AniListSeason | null
  seasonYear?: number | null
  startDate?: { year?: number | null; month?: number | null; day?: number | null } | null
  endDate?: { year?: number | null; month?: number | null; day?: number | null } | null
  genres?: string[] | null
  averageScore?: number | null
  meanScore?: number | null
  popularity?: number | null
  favourites?: number | null
  isAdult?: boolean | null
  bannerImage?: string | null
  trailer?: AniListTrailer | null
  coverImage?: AniListImageUrls | null
  studios?: { nodes?: AniListStudio[] | null } | null
  relations?: { edges?: AniListRelationEdge[] | null } | null
  characters?: { edges?: AniListCharacterEdge[] | null } | null
  staff?: { edges?: AniListStaffEdge[] | null } | null
  streamingEpisodes?: AniListStreamingEpisode[] | null
}

export interface AniListPageInfo {
  total?: number | null
  currentPage?: number | null
  lastPage?: number | null
  perPage?: number | null
}

export interface AniListPage<T> {
  pageInfo?: AniListPageInfo | null
  media?: T[] | null
}

export interface AniListGraphQLResponse<T> {
  data?: T | null
  errors?: Array<{ message?: string | null; status?: number | null; code?: number | null }> | null
}

// ---------------------------------------------------------------------------
// Normalized, CINEMAX-facing shapes
// ---------------------------------------------------------------------------

/** All three title forms plus every published synonym, for matching. */
export interface AnimeTitleSet {
  romaji?: string
  english?: string
  native?: string
  synonyms: string[]
}

/**
 * A single related entry.
 *
 * `type` is preserved because a MANGA relation must never be confused with an
 * anime episode or sequels-of-an-anime.
 */
export interface AnimeRelation {
  anilistId: number
  type: AniListMediaType
  relationType: AniListRelationType | 'UNKNOWN'
  title?: string
}

export interface AnimeCharacterCredit {
  anilistId: number
  name: string
  role: 'MAIN' | 'SUPPORTING' | 'BACKGROUND' | 'UNKNOWN'
  /** Japanese voice actor when AniList publishes one for this character. */
  voiceActor?: { anilistId: number; name: string }
}

export interface AnimeStaffCredit {
  anilistId: number
  name: string
  role: string
}

export interface NormalizedAnime {
  anilistId: number
  idMal?: number
  type: AniListMediaType
  titles: AnimeTitleSet
  description?: string
  format?: AniListFormat
  status?: AniListMediaStatus
  /** Authoritative episode COUNT from AniList. Undefined when unpublished. */
  episodeCount?: number
  /** Minutes per episode. Not a resolution and not a quality claim. */
  episodeDurationMinutes?: number
  season?: AniListSeason
  seasonYear?: number
  startYear?: number
  genres: string[]
  studios: string[]
  averageScore?: number
  popularity?: number
  isAdult: boolean
  posterUrl?: string
  bannerUrl?: string
  trailer?: { site: string; id: string }
  relations: AnimeRelation[]
  characters: AnimeCharacterCredit[]
  staff: AnimeStaffCredit[]
  /**
   * Display titles only. Never a numbering source — see `anime.ts`.
   * Kept separate from `episodeCount` so no caller can mistake one for the
   * other.
   */
  streamingDisplayTitles: string[]
}
