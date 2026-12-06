const DEFAULT_BASE_URL = 'https://api.themoviedb.org/3'

export class TmdbApiError extends Error {
  constructor(status, endpoint) {
    super(`TMDB request failed (${status}) for ${endpoint}`)
    this.name = 'TmdbApiError'
    this.status = status
    this.endpoint = endpoint
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Server-side TMDB client for secure GitHub Actions/build jobs. Credentials
 * are accepted only through the caller's environment; this module never logs
 * them, and error messages never contain the request URL.
 */
export function createTmdbClient({ readAccessToken, apiKey, baseUrl, language = 'en-US', fetchImpl = fetch, maxRetries = 2, minIntervalMs = 0 } = {}) {
  const token = String(readAccessToken ?? '').trim()
  const key = String(apiKey ?? '').trim()
  if (!token && !key) throw new Error('TMDB credentials are not configured.')
  const base = String(baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
  let lastRequestAt = 0

  async function request(endpoint, { params = {}, signal } = {}) {
    if (minIntervalMs > 0) {
      const elapsed = Date.now() - lastRequestAt
      if (elapsed < minIntervalMs) await wait(minIntervalMs - elapsed)
      lastRequestAt = Date.now()
    }
    const url = new URL(`${base}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`)
    url.searchParams.set('language', language)
    for (const [name, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(name, String(value))
    }
    if (!token) url.searchParams.set('api_key', key)
    const headers = { Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`

    let lastError
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      let response
      try {
        response = await fetchImpl(url.toString(), { headers, signal })
      } catch (error) {
        if (error?.name === 'AbortError') throw error
        lastError = error
        if (attempt === maxRetries) break
        await wait(300 * 2 ** attempt)
        continue
      }
      if (response.ok) return response.json()
      if (response.status === 401 || response.status === 403) throw new TmdbApiError(response.status, endpoint)
      if (response.status === 404) throw new TmdbApiError(404, endpoint)
      if (response.status === 429 || response.status >= 500) {
        if (attempt === maxRetries) throw new TmdbApiError(response.status, endpoint)
        const retryAfter = Number(response.headers.get('retry-after') ?? '0')
        await wait(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt)
        continue
      }
      throw new TmdbApiError(response.status, endpoint)
    }
    throw lastError instanceof Error ? lastError : new Error('TMDB request failed.')
  }

  return {
    request,
    configuration: () => request('/configuration'),
    movie: (id, { appendToResponse = ['credits', 'videos', 'external_ids', 'release_dates', 'alternative_titles'], ...rest } = {}) =>
      request(`/movie/${id}`, { ...rest, params: { ...rest.params, append_to_response: appendToResponse.join(',') } }),
    tv: (id, { appendToResponse = ['credits', 'videos', 'external_ids', 'alternative_titles'], ...rest } = {}) =>
      request(`/tv/${id}`, { ...rest, params: { ...rest.params, append_to_response: appendToResponse.join(',') } }),
    season: (seriesId, seasonNumber, options) => request(`/tv/${seriesId}/season/${seasonNumber}`, options),
    episode: (seriesId, seasonNumber, episodeNumber, options) =>
      request(`/tv/${seriesId}/season/${seasonNumber}/episode/${episodeNumber}`, options),
    find: (externalId, externalSource = 'imdb_id', options = {}) =>
      request(`/find/${encodeURIComponent(externalId)}`, {
        ...options,
        params: { ...options.params, external_source: externalSource },
      }),
    searchMovie: (query, year, options = {}) =>
      request('/search/movie', {
        ...options,
        params: { ...options.params, query, year, include_adult: false },
      }),
    searchTv: (query, year, options = {}) =>
      request('/search/tv', {
        ...options,
        params: { ...options.params, query, first_air_date_year: year, include_adult: false },
      }),
    person: (id, options = {}) =>
      request(`/person/${id}`, {
        ...options,
        params: { ...options.params, append_to_response: 'combined_credits,external_ids' },
      }),
  }
}
