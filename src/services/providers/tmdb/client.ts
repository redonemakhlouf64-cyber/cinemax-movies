import type {
  TmdbFindResult,
  TmdbImageConfiguration,
  TmdbMovieDetails,
  TmdbPerson,
  TmdbSearchMovie,
  TmdbSearchResult,
  TmdbSearchTv,
  TmdbSeasonDetails,
  TmdbTvDetails,
  TmdbEpisode,
} from './types'

export interface TmdbClientOptions {
  /** Preferred server-side credential. Never expose this in a VITE_* variable. */
  readAccessToken?: string
  /** v3 API key fallback. Also server-side only. */
  apiKey?: string
  baseUrl?: string
  language?: string
  fetchImpl?: typeof fetch
  maxRetries?: number
}

export class TmdbApiError extends Error {
  readonly status: number
  readonly endpoint: string

  constructor(status: number, endpoint: string, message?: string) {
    super(message ?? `TMDB request failed (${status}) for ${endpoint}`)
    this.name = 'TmdbApiError'
    this.status = status
    this.endpoint = endpoint
  }
}

export interface TmdbRequestOptions {
  signal?: AbortSignal
  language?: string
  appendToResponse?: string[]
  params?: Record<string, string | number | boolean | undefined>
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Typed TMDB API client for secure build jobs and trusted server-side tools.
 *
 * It is intentionally not imported by the public React application. No token
 * is read from `import.meta.env`; the caller supplies the credential, and the
 * credential is sent in an Authorization header (or the documented api_key
 * parameter when only a v3 key is available). Error messages never include the
 * credential or the full request URL.
 */
export function createTmdbClient(options: TmdbClientOptions) {
  const token = (options.readAccessToken ?? '').trim()
  const apiKey = (options.apiKey ?? '').trim()
  if (!token && !apiKey) throw new Error('TMDB credentials are not configured.')
  const baseUrl = (options.baseUrl ?? 'https://api.themoviedb.org/3').replace(/\/+$/, '')
  const fetchImpl = options.fetchImpl ?? fetch
  const maxRetries = options.maxRetries ?? 2
  const defaultLanguage = options.language ?? 'en-US'

  async function request<T>(endpoint: string, requestOptions: TmdbRequestOptions = {}): Promise<T> {
    const url = new URL(`${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`)
    url.searchParams.set('language', requestOptions.language ?? defaultLanguage)
    if (requestOptions.appendToResponse?.length) {
      url.searchParams.set('append_to_response', requestOptions.appendToResponse.join(','))
    }
    for (const [key, value] of Object.entries(requestOptions.params ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value))
    }
    if (!token) url.searchParams.set('api_key', apiKey)

    const headers: Record<string, string> = { Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`

    let lastError: unknown
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      let response: Response
      try {
        response = await fetchImpl(url.toString(), { headers, signal: requestOptions.signal })
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error
        lastError = error
        if (attempt === maxRetries) break
        await delay(250 * 2 ** attempt)
        continue
      }
      if (response.ok) return (await response.json()) as T
      if (response.status === 401 || response.status === 403) {
        throw new TmdbApiError(response.status, endpoint, 'TMDB rejected the credential.')
      }
      if (response.status === 404) throw new TmdbApiError(404, endpoint, 'TMDB resource not found.')
      if (response.status === 429 || response.status >= 500) {
        const retryAfter = Number(response.headers.get('retry-after') ?? '0')
        if (attempt < maxRetries) {
          await delay(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt)
          continue
        }
      }
      lastError = new TmdbApiError(response.status, endpoint)
      break
    }
    if (lastError instanceof Error) throw lastError
    throw new Error('TMDB request failed.')
  }

  return {
    request,
    configuration: () => request<TmdbImageConfiguration>('/configuration'),
    movie: (id: number, requestOptions?: TmdbRequestOptions) =>
      request<TmdbMovieDetails>(`/movie/${id}`, {
        ...requestOptions,
        appendToResponse: ['credits', 'videos', 'external_ids', 'release_dates', 'alternative_titles'],
      }),
    tv: (id: number, requestOptions?: TmdbRequestOptions) =>
      request<TmdbTvDetails>(`/tv/${id}`, {
        ...requestOptions,
        appendToResponse: ['credits', 'videos', 'external_ids', 'alternative_titles'],
      }),
    season: (seriesId: number, seasonNumber: number, requestOptions?: TmdbRequestOptions) =>
      request<TmdbSeasonDetails>(`/tv/${seriesId}/season/${seasonNumber}`, requestOptions),
    episode: (seriesId: number, seasonNumber: number, episodeNumber: number, requestOptions?: TmdbRequestOptions) =>
      request<TmdbEpisode>(`/tv/${seriesId}/season/${seasonNumber}/episode/${episodeNumber}`, requestOptions),
    searchMovie: (query: string, year?: number, requestOptions?: TmdbRequestOptions) =>
      request<TmdbSearchResult<TmdbSearchMovie>>('/search/movie', {
        ...requestOptions,
        params: { ...requestOptions?.params, query, year, include_adult: false },
      }),
    searchTv: (query: string, year?: number, requestOptions?: TmdbRequestOptions) =>
      request<TmdbSearchResult<TmdbSearchTv>>('/search/tv', {
        ...requestOptions,
        params: { ...requestOptions?.params, query, first_air_date_year: year, include_adult: false },
      }),
    find: (externalId: string, externalSource: 'imdb_id' | 'tvdb_id' | 'tvrage_id' | 'facebook_id' | 'twitter_id' | 'instagram_id', requestOptions?: TmdbRequestOptions) =>
      request<TmdbFindResult>(`/find/${encodeURIComponent(externalId)}`, {
        ...requestOptions,
        params: { ...requestOptions?.params, external_source: externalSource },
      }),
    person: (id: number, requestOptions?: TmdbRequestOptions) =>
      request<TmdbPerson>(`/person/${id}`, {
        ...requestOptions,
        appendToResponse: ['combined_credits', 'external_ids'],
      }),
  }
}

export type TmdbClient = ReturnType<typeof createTmdbClient>
