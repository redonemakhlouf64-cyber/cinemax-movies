export type MediaType = 'movie' | 'series' | 'anime'
export type SafetyStatus = 'SAFE' | 'REVIEW' | 'REJECTED'

export interface SourceRef {
  id: string
  name: string
  url: string
  license: string
  licenseUrl?: string
  retrievedAt: string
  fields: string[]
}

export interface Credit {
  id?: string
  name: string
  character?: string
  job?: string
  image?: string
}

export interface TitleSummary {
  id: string
  type: MediaType
  title: string
  originalTitle?: string
  year?: number
  rating?: number
  votes?: number
  genres: string[]
  language?: string
  poster?: string
  runtime?: number
  seasons?: number
  episodes?: number
  animeFormat?: string
  safety?: SafetyStatus
  moderationStatus?: SafetyStatus
  imdbId?: string
  country?: string
}

export interface MediaTitle extends TitleSummary {
  overview?: string
  tagline?: string
  releaseDate?: string
  endYear?: number
  status?: string
  popularity?: number
  backdrop?: string
  cast: Credit[]
  directors: Credit[]
  writers?: Credit[]
  producers?: Credit[]
  studios?: string[]
  countries?: string[]
  languages?: string[]
  contentRating?: string
  sourceId?: string
  provenance: {
    source: string
    sourceName: string
    sourceUrl: string
    license: string
    fields: string[]
  }
  similar?: TitleSummary[]
  episodeHighlights?: EpisodeHighlight[]
  trailerUrl?: string
}

export interface EpisodeHighlight {
  id: string
  title: string
  season?: number
  episode?: number
  rating?: number
  year?: number
}

export interface PersonRef {
  id: string
  name: string
  image?: string
  department?: string
}

export interface Person extends PersonRef {
  popularity?: number
  gender?: string
  knownFor?: string
  creditCount: number
  roles: PersonCredit[]
  provenance: {
    source: string
    sourceName: string
    license: string
  }
}

export interface PersonCredit {
  titleId: string
  title: string
  year?: number
  type: MediaType
  character?: string
  job?: string
  poster?: string
}

export interface PersonSummary {
  id: string
  name: string
  department?: string
  image?: string
  popularity?: number
  creditCount: number
}

export interface GenreInfo {
  name: string
  count: number
  image?: string
  backdrop?: string
}

export interface LanguageInfo {
  code: string
  name: string
  nativeName?: string
  count: number
}

export interface Manifest {
  version: string
  generatedAt: string
  site: {
    name: string
    tagline: string
  }
  counts: {
    movies: number
    series: number
    anime: number
    animeApproved: number
    animeReview: number
    animeRejected: number
    people: number
    titles: number
    episodes: number
    genres: number
  }
  sources: SourceRef[]
  genres: GenreInfo[]
  languages: LanguageInfo[]
  featured: TitleSummary[]
  checksum: string
}

export interface HomeSection {
  key: string
  titleKey: string
  eyebrowKey?: string
  layout?: 'carousel' | 'grid' | 'ranked'
  viewAllTo?: string
  items: TitleSummary[]
}

export interface HomeData {
  hero: MediaTitle[]
  sections: HomeSection[]
  spotlight: TitleSummary[]
  genreHighlights: GenreInfo[]
  stats: {
    titles: number
    movies: number
    series: number
    anime: number
    people: number
  }
}

export interface BrowseEntry extends TitleSummary {
  originalTitle?: string
  popularity?: number
  votes?: number
  credits?: string
  country?: string
  source?: string
}

export interface SearchEntry {
  i: string
  t: string
  o?: string
  y?: number
  ty: MediaType
  g: string[]
  l?: string
  r?: number
  v?: number
  p?: string
}

export interface PersonIndexEntry {
  id: string
  name: string
  dept?: string
  img?: string
  pop?: number
  count: number
}

export type SortKey = 'popular' | 'rating' | 'newest' | 'oldest' | 'title' | 'votes'

export interface BrowseFilters {
  q: string
  type: 'all' | MediaType
  genre: string
  language: string
  country: string
  year: string
  minRating: number
  decade: string
  sort: SortKey
  page: number
}

export interface EpisodeRecord {
  id: string
  number?: number
  title: string
  year?: number
  runtime?: number
  rating?: number
}

export interface SeasonRecord {
  season: number
  episodes: EpisodeRecord[]
}

export interface EpisodeData {
  titleId: string
  imdbId?: string
  source: string
  generatedAt: string
  seasons: SeasonRecord[]
}
