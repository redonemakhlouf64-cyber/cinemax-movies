export interface TmdbIdRecord {
  tmdbId: number
  mediaType: 'movie' | 'tv'
  evidence?: string
}

export interface TmdbIdMapFile {
  version: number
  generatedAt: string
  method: string
  titles: Record<string, TmdbIdRecord>
}

export type TmdbTitleKind = 'movie' | 'tv'

export interface TmdbImageConfiguration {
  base_url: string
  secure_base_url: string
  backdrop_sizes: string[]
  logo_sizes: string[]
  poster_sizes: string[]
  profile_sizes: string[]
  still_sizes: string[]
}

export interface TmdbMovieDetails {
  id: number
  imdb_id?: string | null
  title: string
  original_title?: string
  overview?: string
  release_date?: string
  runtime?: number | null
  status?: string
  tagline?: string
  vote_average?: number
  vote_count?: number
  popularity?: number
  original_language?: string
  poster_path?: string | null
  backdrop_path?: string | null
  genres?: { id: number; name: string }[]
  production_companies?: { id: number; name: string }[]
  production_countries?: { iso_3166_1: string; name: string }[]
  spoken_languages?: { iso_639_1: string; name: string; english_name?: string }[]
  belongs_to_collection?: { id: number; name: string } | null
  external_ids?: Record<string, string | null>
  credits?: TmdbCredits
  videos?: { results: TmdbVideo[] }
  release_dates?: { results: TmdbReleaseDateCountry[] }
}

export interface TmdbTvDetails {
  id: number
  name: string
  original_name?: string
  overview?: string
  first_air_date?: string
  last_air_date?: string
  number_of_seasons?: number
  number_of_episodes?: number
  status?: string
  tagline?: string
  vote_average?: number
  vote_count?: number
  popularity?: number
  original_language?: string
  poster_path?: string | null
  backdrop_path?: string | null
  genres?: { id: number; name: string }[]
  networks?: { id: number; name: string }[]
  production_companies?: { id: number; name: string }[]
  production_countries?: { iso_3166_1: string; name: string }[]
  spoken_languages?: { iso_639_1: string; name: string; english_name?: string }[]
  external_ids?: Record<string, string | null>
  credits?: TmdbCredits
  videos?: { results: TmdbVideo[] }
  seasons?: TmdbSeasonSummary[]
}

export interface TmdbSeasonSummary {
  id: number
  name: string
  season_number: number
  episode_count?: number
  air_date?: string | null
  overview?: string
  poster_path?: string | null
}

export interface TmdbSeasonDetails extends TmdbSeasonSummary {
  episodes?: TmdbEpisode[]
}

export interface TmdbEpisode {
  id: number
  name: string
  episode_number: number
  season_number: number
  overview?: string
  air_date?: string | null
  runtime?: number | null
  still_path?: string | null
  vote_average?: number
  vote_count?: number
}

export interface TmdbPerson {
  id: number
  name: string
  biography?: string
  birthday?: string | null
  deathday?: string | null
  place_of_birth?: string | null
  known_for_department?: string
  popularity?: number
  profile_path?: string | null
  external_ids?: Record<string, string | null>
  combined_credits?: {
    cast?: TmdbCredit[]
    crew?: TmdbCredit[]
  }
}

export interface TmdbCredit {
  id: number
  media_type?: 'movie' | 'tv'
  title?: string
  name?: string
  character?: string
  job?: string
  department?: string
  release_date?: string
  first_air_date?: string
  poster_path?: string | null
}

export interface TmdbCredits {
  cast?: TmdbCredit[]
  crew?: TmdbCredit[]
}

export interface TmdbVideo {
  id: string
  key: string
  name: string
  site: string
  type: string
  official: boolean
  iso_639_1?: string
  iso_3166_1?: string
}

export interface TmdbReleaseDateCountry {
  iso_3166_1: string
  release_dates: { certification?: string; type?: number; release_date?: string }[]
}

export interface TmdbFindResult {
  movie_results: TmdbMovieDetails[]
  tv_results: TmdbTvDetails[]
  person_results: TmdbPerson[]
  tv_episode_results: unknown[]
  tv_season_results: unknown[]
}

export interface TmdbSearchResult<T> {
  page: number
  results: T[]
  total_pages: number
  total_results: number
}

export interface TmdbSearchMovie {
  id: number
  title: string
  original_title?: string
  release_date?: string
  poster_path?: string | null
  vote_average?: number
  vote_count?: number
  popularity?: number
}

export interface TmdbSearchTv {
  id: number
  name: string
  original_name?: string
  first_air_date?: string
  poster_path?: string | null
  vote_average?: number
  vote_count?: number
  popularity?: number
}
