import type {
  AniListFormat,
  AniListMedia,
  AniListMediaType,
  NormalizedAnime,
  AnimeCharacterCredit,
  AnimeRelation,
  AnimeStaffCredit,
} from './types'

// ---------------------------------------------------------------------------
// Reusable GraphQL documents
// ---------------------------------------------------------------------------

/**
 * Core fields for identification and catalogue enrichment.
 *
 * `streamingEpisodes` is requested only so the count of partner-supplied
 * display titles is visible to callers. It carries no episode numbers and is
 * never used for numbering — see `resolveEpisodeIdentity`.
 */
export const MEDIA_CORE_QUERY = /* GraphQL */ `
  query CineMaxMedia($id: Int) {
    Media(id: $id) {
      id
      type
      idMal
      title { romaji english native }
      synonyms
      format
      status
      episodes
      duration
      season
      seasonYear
      startDate { year month day }
      endDate { year month day }
      genres
      averageScore
      popularity
      isAdult
      bannerImage
      trailer { id site }
      coverImage { large medium }
      studios(isMain: true) { nodes { id name } }
    }
  }
`

export const MEDIA_ENRICHED_QUERY = /* GraphQL */ `
  query CineMaxMediaEnriched($id: Int, $charPage: Int, $staffPage: Int) {
    Media(id: $id) {
      id
      type
      title { romaji english native }
      synonyms
      format
      status
      episodes
      isAdult
      relations { edges { relationType node { id type title { romaji english native } } } }
      characters(page: $charPage, perPage: 25) {
        edges {
          role
          node { id name { full } }
          voiceActors(language: JAPANESE) { id name { full } }
        }
      }
      staff(page: $staffPage, perPage: 25) { edges { role node { id name { full } } } }
      streamingEpisodes { title thumbnail }
    }
  }
`

export const SEARCH_ANIME_QUERY = /* GraphQL */ `
  query CineMaxSearchAnime($search: String, $page: Int) {
    Page(page: $page, perPage: 25) {
      pageInfo { total currentPage lastPage perPage }
      media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
        id
        type
        title { romaji english native }
        synonyms
        format
        status
        episodes
        season
        seasonYear
        startDate { year month day }
        genres
        averageScore
        popularity
        isAdult
        coverImage { large medium }
      }
    }
  }
`

// ---------------------------------------------------------------------------
// Title normalization and matching
// ---------------------------------------------------------------------------

/**
 * Collapses a title to a comparison form: NFKC so full-width and composed
 * forms agree, case-folded, combining marks stripped (removes most diacritics),
 * and every run of non-alphanumerics collapsed to a single space.
 *
 * Deliberately does NOT drop articles or word order — "Death Note" and
 * "Note Death" are different titles, and fuzzying them would manufacture a
 * match that no source supports.
 */
export function normalizeTitleForMatch(value: string): string {
  return value
    // NFKC first so full-width Latin folds to ASCII.
    .normalize('NFKC')
    .toLowerCase()
    // NFD then strip combining marks so "Nä" and "Na" compare equal. Doing
    // this before NFKC would be pointless — NFKC re-composes the marks back
    // into single precomposed letters that \p{M} will not match.
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

export type TitleMatchConfidence = 'EXACT' | 'ALIAS' | 'YEAR_ADJUSTED' | 'NO_MATCH'
export type TitleMatchField = 'english' | 'romaji' | 'native' | 'synonym' | 'none'

export interface TitleMatchTarget {
  title: string
  /** Release year from the CINEMAX record, when known. */
  year?: number
}

export interface TitleMatchResult {
  anilistId: number
  confidence: TitleMatchConfidence
  matchedOn: TitleMatchField
  /** 0..1. `NO_MATCH` is always 0 so it can never outrank a real match. */
  score: number
  /** Human-readable basis, safe to record in an audit log. */
  reason: string
}

interface MatchCandidate {
  anilistId: number
  titles: { romaji?: string; english?: string; native?: string }
  synonyms: string[]
  startYear?: number
}

function yearsCompatible(targetYear: number | undefined, candidateYear: number | undefined): boolean {
  if (targetYear === undefined || candidateYear === undefined) return true
  // AniList seasons straddle calendar years (Winter 2017 includes Dec 2016),
  // and a re-release can legitimately differ by a year. Two years of slack
  // rejects obvious mismatches without discarding correct matches.
  return Math.abs(targetYear - candidateYear) <= 1
}

/**
 * Scores one candidate against a target. Returns `NO_MATCH` unless a title
 * actually matches AND the years are compatible.
 *
 * An exact title match with a conflicting year is reported as `NO_MATCH`
 * rather than downgraded: a title that is right but from the wrong year is
 * still the wrong record, and guessing between them is exactly the failure
 * mode this function exists to prevent.
 */
export function matchCandidate(target: TitleMatchTarget, candidate: MatchCandidate): TitleMatchResult {
  const wanted = normalizeTitleForMatch(target.title)
  if (!wanted) {
    return { anilistId: candidate.anilistId, confidence: 'NO_MATCH', matchedOn: 'none', score: 0, reason: 'Empty target title.' }
  }
  if (!yearsCompatible(target.year, candidate.startYear)) {
    return {
      anilistId: candidate.anilistId,
      confidence: 'NO_MATCH',
      matchedOn: 'none',
      score: 0,
      reason: `Title years differ (target ${target.year ?? 'unknown'} vs candidate ${candidate.startYear ?? 'unknown'}).`,
    }
  }

  const exactFields: Array<[TitleMatchField, string | undefined]> = [
    ['english', candidate.titles.english],
    ['romaji', candidate.titles.romaji],
    ['native', candidate.titles.native],
  ]
  for (const [field, value] of exactFields) {
    if (value && normalizeTitleForMatch(value) === wanted) {
      // "Year adjusted" means the years were both known AND differed. When
      // either year is absent there is nothing to adjust — the title simply
      // matched exactly and the year could not contradict it.
      const yearsDiffer =
        target.year !== undefined && candidate.startYear !== undefined && target.year !== candidate.startYear
      return {
        anilistId: candidate.anilistId,
        confidence: yearsDiffer ? 'YEAR_ADJUSTED' : 'EXACT',
        matchedOn: field,
        score: yearsDiffer ? 0.9 : 1,
        reason: yearsDiffer ? `Exact ${field} title match, years differ within tolerance.` : `Exact ${field} title match.`,
      }
    }
  }

  for (const synonym of candidate.synonyms) {
    if (synonym && normalizeTitleForMatch(synonym) === wanted) {
      return {
        anilistId: candidate.anilistId,
        confidence: 'ALIAS',
        matchedOn: 'synonym',
        score: 0.8,
        reason: 'Matched a published alternative title.',
      }
    }
  }

  return {
    anilistId: candidate.anilistId,
    confidence: 'NO_MATCH',
    matchedOn: 'none',
    score: 0,
    reason: 'No title form matched.',
  }
}

/**
 * Picks the single best candidate. Ties are broken deterministically by
 * AniList id so repeated runs produce the same answer.
 *
 * Returns `NO_MATCH` with score 0 when nothing qualifies, which callers must
 * treat as "unresolved" — never as a silent fallback to the first result.
 */
export function selectAnimeMatch(target: TitleMatchTarget, candidates: MatchCandidate[]): TitleMatchResult & { considered: number } {
  let best: TitleMatchResult | null = null
  for (const candidate of candidates) {
    const result = matchCandidate(target, candidate)
    if (result.confidence === 'NO_MATCH') continue
    if (
      best === null ||
      result.score > best.score ||
      (result.score === best.score && result.anilistId < best.anilistId)
    ) {
      best = result
    }
  }
  if (!best) {
    return {
      anilistId: 0,
      confidence: 'NO_MATCH',
      matchedOn: 'none',
      score: 0,
      reason: candidates.length ? 'No candidate matched the title and year.' : 'No candidates supplied.',
      considered: candidates.length,
    }
  }
  return { ...best, considered: candidates.length }
}

// ---------------------------------------------------------------------------
// Episode identity — the rule that prevents wrong-episode mapping
// ---------------------------------------------------------------------------

export type EpisodeMappingVerdict =
  /** AniList confirms this episode number exists for this entry. */
  | 'VERIFIED'
  /** The requested number is below 1 or above the published episode count. */
  | 'OUT_OF_RANGE'
  /** AniList publishes no episode count for this entry, so nothing is verifiable. */
  | 'COUNT_UNKNOWN'
  /**
   * AniList's `season` field is the BROADCAST season (WINTER/SPRING/SUMMER/
   * FALL), not a season number. AniList publishes no season numbers at all, so
   * a request for season 2+ cannot be verified here.
   */
  | 'SEASON_NOT_PUBLISHED'
  /** A MANGA entry. Chapters are never episodes. */
  | 'MANGA'
  /** The entry is not a series (a film or single work). */
  | 'NOT_A_SERIES'

export interface EpisodeIdentityRequest {
  mediaType?: AniListMediaType | null
  format?: AniListFormat | null
  /** `Media.episodes` as published by AniList. Null when unpublished. */
  episodeCount?: number | null
  seasonNumber: number
  episodeNumber: number
}

export interface EpisodeIdentity {
  seasonNumber: number
  episodeNumber: number
  verdict: EpisodeMappingVerdict
  /**
   * Absolute (series-wide) episode number. Set ONLY when `verdict` is
   * `VERIFIED` and the season is 1, where absolute and season numbering
   * coincide. Left undefined rather than computed when they cannot be proven
   * equal — an unproven number is worse than an absent one.
   */
  absoluteEpisodeNumber?: number
  format?: AniListFormat
  reason: string
}

const NON_SERIES_FORMATS = new Set<AniListFormat>(['MOVIE', 'MUSIC', 'NOVEL', 'ONE_SHOT'])

/**
 * Decides whether a season/episode pair can be mapped onto an AniList entry.
 *
 * The function is intentionally conservative. It answers one of six verdicts
 * and refuses to produce a number it cannot justify, which is what "never
 * silently map an incorrect episode to a different episode" requires in
 * practice:
 *
 *  - A chapter is never an episode (`MANGA`).
 *  - A number above the published count is `OUT_OF_RANGE`, not clamped.
 *  - A missing count is `COUNT_UNKNOWN`, not assumed to be 12 or 26.
 *  - Season 2+ is `SEASON_NOT_PUBLISHED`, because AniList has no season
 *    numbers and its `season` field means something else entirely.
 *  - Split cours and sequels are separate AniList entries linked by a
 *    `SEQUEL`/`PREQUEL` relation; they are never reached by offsetting an
 *    episode number here.
 */
export function resolveEpisodeIdentity(request: EpisodeIdentityRequest): EpisodeIdentity {
  const { mediaType, format, episodeCount, seasonNumber, episodeNumber } = request
  const base = { seasonNumber, episodeNumber, format: format ?? undefined }

  if (mediaType === 'MANGA') {
    return { ...base, verdict: 'MANGA', reason: 'AniList entry is a manga; chapters are not episodes.' }
  }

  if (format && NON_SERIES_FORMATS.has(format)) {
    return { ...base, verdict: 'NOT_A_SERIES', reason: `AniList format ${format} is not a numbered series.` }
  }

  if (!Number.isInteger(seasonNumber) || seasonNumber < 1) {
    return { ...base, verdict: 'OUT_OF_RANGE', reason: 'Season number must be a positive integer.' }
  }
  if (!Number.isInteger(episodeNumber) || episodeNumber < 1) {
    return { ...base, verdict: 'OUT_OF_RANGE', reason: 'Episode number must be a positive integer.' }
  }

  if (episodeCount === null || episodeCount === undefined || !Number.isInteger(episodeCount) || episodeCount < 1) {
    return { ...base, verdict: 'COUNT_UNKNOWN', reason: 'AniList publishes no episode count for this entry.' }
  }

  if (episodeNumber > episodeCount) {
    return {
      ...base,
      verdict: 'OUT_OF_RANGE',
      reason: `Requested episode ${episodeNumber} exceeds the published count of ${episodeCount}.`,
    }
  }

  if (seasonNumber > 1) {
    return {
      ...base,
      verdict: 'SEASON_NOT_PUBLISHED',
      reason: 'AniList publishes no season numbers; follow SEQUEL/PREQUEL relations instead.',
    }
  }

  return {
    ...base,
    verdict: 'VERIFIED',
    absoluteEpisodeNumber: episodeNumber,
    reason: `Episode ${episodeNumber} is within the published count of ${episodeCount}.`,
  }
}

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

function firstString(...values: Array<string | null | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = typeof value === 'string' ? value.trim() : ''
    if (trimmed) return trimmed
  }
  return undefined
}

/**
 * Converts an AniList `Media` into the CINEMAX shape.
 *
 * Absent fields stay absent. In particular `episodeCount` is only set when
 * AniList actually published a number, and `isAdult` defaults to `true` when
 * the field is missing so an unflagged record is never treated as safe by
 * default — moderation still has to classify it.
 */
export function normalizeAnime(media: AniListMedia): NormalizedAnime {
  const relations: AnimeRelation[] = (media.relations?.edges ?? [])
    .map((edge): AnimeRelation | null => {
      const node = edge?.node
      if (!node?.id) return null
      return {
        anilistId: node.id,
        type: node.type,
        relationType: edge?.relationType ?? 'UNKNOWN',
        title: firstString(node.title?.english, node.title?.romaji, node.title?.native),
      }
    })
    .filter((item): item is AnimeRelation => item !== null)

  const characters: AnimeCharacterCredit[] = (media.characters?.edges ?? [])
    .map((edge): AnimeCharacterCredit | null => {
      const node = edge?.node
      if (!node?.id) return null
      const name = firstString(node.name?.full)
      if (!name) return null
      const voiceActor = edge?.voiceActors?.[0]
      const voiceName = firstString(voiceActor?.name?.full)
      return {
        anilistId: node.id,
        name,
        role: edge?.role ?? 'UNKNOWN',
        voiceActor:
          voiceActor?.id && voiceName ? { anilistId: voiceActor.id, name: voiceName } : undefined,
      }
    })
    .filter((item): item is AnimeCharacterCredit => item !== null)

  const staff: AnimeStaffCredit[] = (media.staff?.edges ?? [])
    .map((edge): AnimeStaffCredit | null => {
      const node = edge?.node
      if (!node?.id) return null
      const name = firstString(node.name?.full)
      const role = firstString(edge?.role)
      if (!name || !role) return null
      return { anilistId: node.id, name, role }
    })
    .filter((item): item is AnimeStaffCredit => item !== null)

  const trailerId = firstString(media.trailer?.id)
  const trailerSite = firstString(media.trailer?.site)

  const episodeCount =
    Number.isInteger(media.episodes) && (media.episodes ?? 0) > 0 ? (media.episodes as number) : undefined

  return {
    anilistId: media.id,
    idMal: media.idMal ?? undefined,
    type: media.type ?? 'ANIME',
    titles: {
      romaji: firstString(media.title?.romaji),
      english: firstString(media.title?.english),
      native: firstString(media.title?.native),
      synonyms: (media.synonyms ?? []).filter((value): value is string => typeof value === 'string' && value.trim() !== ''),
    },
    description: firstString(media.description),
    format: media.format ?? undefined,
    status: media.status ?? undefined,
    episodeCount,
    episodeDurationMinutes:
      Number.isInteger(media.duration) && (media.duration ?? 0) > 0 ? (media.duration as number) : undefined,
    season: media.season ?? undefined,
    seasonYear: media.seasonYear ?? undefined,
    startYear: media.startDate?.year ?? undefined,
    genres: (media.genres ?? []).filter((value): value is string => typeof value === 'string'),
    studios: (media.studios?.nodes ?? [])
      .map((studio) => (studio ? studio.name : ''))
      .filter((name): name is string => typeof name === 'string' && name.trim() !== ''),
    averageScore: media.averageScore ?? undefined,
    popularity: media.popularity ?? undefined,
    // Default to true when AniList omits the flag: an unknown adult flag must
    // never read as "not adult". Moderation still decides the final verdict.
    isAdult: media.isAdult ?? true,
    posterUrl: firstString(media.coverImage?.large, media.coverImage?.medium),
    bannerUrl: firstString(media.bannerImage),
    trailer: trailerId && trailerSite ? { site: trailerSite, id: trailerId } : undefined,
    relations,
    characters,
    staff,
    streamingDisplayTitles: (media.streamingEpisodes ?? [])
      .map((episode) => (episode && typeof episode.title === 'string' ? episode.title.trim() : ''))
      .filter(Boolean),
  }
}
