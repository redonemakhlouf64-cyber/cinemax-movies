import type { MediaTitle, TitleSummary } from '../../../types'
import { tmdbBackdrop, tmdbPoster } from './images'
import type { TmdbMovieDetails, TmdbTvDetails } from './types'

function yearOf(date: string | undefined | null): number | undefined {
  if (!date || date.length < 4) return undefined
  const year = Number(date.slice(0, 4))
  return Number.isFinite(year) && year > 1800 ? year : undefined
}

function creditsFrom(details: TmdbMovieDetails | TmdbTvDetails) {
  const cast = (details.credits?.cast ?? []).slice(0, 12).map((credit) => ({
    name: credit.name ?? '',
    character: credit.character || undefined,
  })).filter((credit) => credit.name)
  const directors = (details.credits?.crew ?? [])
    .filter((credit) => credit.job === 'Director')
    .slice(0, 4)
    .map((credit) => ({ name: credit.name ?? '' }))
    .filter((credit) => credit.name)
  const writers = (details.credits?.crew ?? [])
    .filter((credit) => ['Writer', 'Screenplay', 'Story'].includes(credit.job ?? ''))
    .slice(0, 6)
    .map((credit) => ({ name: credit.name ?? '' }))
    .filter((credit) => credit.name)
  return { cast, directors, writers }
}

/** Normalises TMDB movie metadata without inventing missing values. */
export function tmdbMovieToTitlePatch(details: TmdbMovieDetails): Partial<MediaTitle> {
  const credits = creditsFrom(details)
  return {
    title: details.title || undefined,
    originalTitle: details.original_title && details.original_title !== details.title ? details.original_title : undefined,
    overview: details.overview || undefined,
    tagline: details.tagline || undefined,
    releaseDate: details.release_date || undefined,
    year: yearOf(details.release_date),
    runtime: details.runtime ?? undefined,
    rating: details.vote_average || undefined,
    votes: details.vote_count || undefined,
    popularity: details.popularity || undefined,
    genres: (details.genres ?? []).map((genre) => genre.name).filter(Boolean),
    language: details.original_language || undefined,
    poster: tmdbPoster(details.poster_path),
    backdrop: tmdbBackdrop(details.backdrop_path),
    cast: credits.cast,
    directors: credits.directors,
    writers: credits.writers,
    studios: (details.production_companies ?? []).map((company) => company.name).filter(Boolean).slice(0, 4),
    countries: (details.production_countries ?? []).map((country) => country.name).filter(Boolean).slice(0, 4),
    status: details.status || undefined,
  }
}

/** Normalises TMDB TV metadata without inventing seasons or episodes. */
export function tmdbTvToTitlePatch(details: TmdbTvDetails): Partial<MediaTitle> {
  const credits = creditsFrom(details)
  return {
    title: details.name || undefined,
    originalTitle: details.original_name && details.original_name !== details.name ? details.original_name : undefined,
    overview: details.overview || undefined,
    tagline: details.tagline || undefined,
    releaseDate: details.first_air_date || undefined,
    year: yearOf(details.first_air_date),
    endYear: yearOf(details.last_air_date),
    rating: details.vote_average || undefined,
    votes: details.vote_count || undefined,
    popularity: details.popularity || undefined,
    genres: (details.genres ?? []).map((genre) => genre.name).filter(Boolean),
    language: details.original_language || undefined,
    poster: tmdbPoster(details.poster_path),
    backdrop: tmdbBackdrop(details.backdrop_path),
    cast: credits.cast,
    directors: credits.directors,
    writers: credits.writers,
    studios: [...(details.networks ?? []), ...(details.production_companies ?? [])].map((entry) => entry.name).filter(Boolean).slice(0, 4),
    countries: (details.production_countries ?? []).map((country) => country.name).filter(Boolean).slice(0, 4),
    seasons: details.number_of_seasons ?? undefined,
    episodes: details.number_of_episodes ?? undefined,
    status: details.status || undefined,
  }
}

/**
 * Fills only empty fields on a trusted CINEMAX record. Existing curated data is
 * never overwritten by a lower-priority provider response, and nothing is
 * added to `safety`/`moderationStatus` because TMDB is not a safety authority.
 */
export function mergeTmdbIntoTitle(
  current: MediaTitle,
  patch: Partial<MediaTitle>,
): Partial<MediaTitle> {
  const merged: Partial<MediaTitle> = {}
  const scalarKeys: (keyof MediaTitle)[] = [
    'originalTitle',
    'overview',
    'tagline',
    'releaseDate',
    'year',
    'endYear',
    'status',
    'runtime',
    'rating',
    'votes',
    'popularity',
    'poster',
    'backdrop',
    'language',
    'seasons',
    'episodes',
  ]
  for (const key of scalarKeys) {
    const currentValue = current[key]
    const nextValue = patch[key]
    if ((currentValue === undefined || currentValue === null || currentValue === '') && nextValue !== undefined && nextValue !== null && nextValue !== '') {
      ;(merged as Record<string, unknown>)[key] = nextValue
    }
  }
  for (const key of ['genres', 'cast', 'directors', 'writers', 'studios', 'countries'] as const) {
    const currentValue = current[key]
    const nextValue = patch[key]
    if ((!currentValue || currentValue.length === 0) && nextValue && nextValue.length) {
      ;(merged as Record<string, unknown>)[key] = nextValue
    }
  }
  return merged
}

/** Keeps summaries and full records aligned when an enrichment patch is used. */
export function summaryPatch(patch: Partial<MediaTitle>): Partial<TitleSummary> {
  const keys: (keyof TitleSummary)[] = [
    'title',
    'originalTitle',
    'year',
    'rating',
    'votes',
    'genres',
    'language',
    'poster',
    'runtime',
    'seasons',
    'episodes',
  ]
  const summary: Partial<TitleSummary> = {}
  for (const key of keys) {
    if (patch[key] !== undefined) (summary as Record<string, unknown>)[key] = patch[key]
  }
  return summary
}
