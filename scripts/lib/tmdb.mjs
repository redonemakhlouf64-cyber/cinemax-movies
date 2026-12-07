const DEFAULT_BASE_URL = 'https://api.themoviedb.org/3'

function positiveId(value) {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('TMDB id must be a positive integer.')
  return id
}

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
  // A v3 API key is the credential supplied to the CINEMAX resolver. If both
  // forms are present, prefer the key so a stale bearer-token secret cannot
  // override a working key. Bearer auth is still used when no key is supplied.
  const useApiKey = Boolean(key)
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
    if (useApiKey) url.searchParams.set('api_key', key)
    const headers = { Accept: 'application/json' }
    if (!useApiKey) headers.Authorization = `Bearer ${token}`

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
    videos: (mediaType, id, options = {}) => {
      if (mediaType !== 'movie' && mediaType !== 'tv') throw new Error('TMDB videos media type must be movie or tv.')
      return request(`/${mediaType}/${positiveId(id)}/videos`, options)
    },
    watchProviders: (mediaType, id, options = {}) => {
      if (mediaType !== 'movie' && mediaType !== 'tv') throw new Error('TMDB watch-provider media type must be movie or tv.')
      return request(`/${mediaType}/${positiveId(id)}/watch/providers`, options)
    },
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

const YOUTUBE_KEY = /^[A-Za-z0-9_-]{11}$/
const WATCH_HOSTS = new Set(['www.themoviedb.org', 'themoviedb.org', 'www.justwatch.com', 'justwatch.com'])

export function isYouTubeKey(value) {
  return typeof value === 'string' && YOUTUBE_KEY.test(value)
}

export function youtubeTrailerUrl(key) {
  return isYouTubeKey(key) ? `https://www.youtube.com/watch?v=${key}` : null
}

/** Returns a safe TMDB/JustWatch watch page, or null. Never invents a deep link. */
export function safeWatchLink(value) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return null
    if (!WATCH_HOSTS.has(url.hostname.toLowerCase())) return null
    return url.toString()
  } catch {
    return null
  }
}

/**
 * Selects an official YouTube trailer from TMDB's /videos response. A teaser,
 * clip, featurette or non-official upload is not substituted for a trailer.
 */
export function pickOfficialTrailer(videos, preferredLanguage = 'en') {
  const list = Array.isArray(videos) ? videos : []
  const candidates = list.filter((video) =>
    video &&
    String(video.site ?? '').toLowerCase() === 'youtube' &&
    String(video.type ?? '').toLowerCase() === 'trailer' &&
    video.official === true &&
    isYouTubeKey(video.key),
  )
  if (!candidates.length) return null
  const preferred = candidates.find((video) => String(video.iso_639_1 ?? '').toLowerCase() === preferredLanguage.toLowerCase())
  const chosen = preferred ?? candidates[0]
  return {
    key: chosen.key,
    name: typeof chosen.name === 'string' && chosen.name.trim() ? chosen.name.trim() : 'Official trailer',
    language: typeof chosen.iso_639_1 === 'string' ? chosen.iso_639_1 : undefined,
  }
}

function providerList(value) {
  if (!Array.isArray(value)) return []
  return value
    .map((provider) => {
      if (!provider || !Number.isSafeInteger(provider.provider_id) || provider.provider_id <= 0) return null
      const name = typeof provider.provider_name === 'string' ? provider.provider_name.trim() : ''
      if (!name) return null
      const logoPath = typeof provider.logo_path === 'string' && /^\/[A-Za-z0-9._/-]+\.(?:jpg|jpeg|png|webp)$/i.test(provider.logo_path)
        ? provider.logo_path
        : undefined
      return {
        id: provider.provider_id,
        name,
        ...(logoPath ? { logoPath } : {}),
      }
    })
    .filter(Boolean)
}

/**
 * Normalises TMDB /watch/providers results for the requested ISO-3166-1
 * regions. Provider names are real TMDB values; nothing is added when TMDB
 * returns no availability for a region.
 */
export function normalizeWatchProviders(payload, regions) {
  const results = payload?.results
  if (!results || typeof results !== 'object') return {}
  const wanted = Array.isArray(regions) && regions.length ? regions : Object.keys(results)
  const watch = {}
  for (const region of wanted) {
    const code = String(region ?? '').toUpperCase()
    if (!/^[A-Z]{2}$/.test(code)) continue
    const entry = results[code]
    if (!entry || typeof entry !== 'object') continue
    const groups = {
      flatrate: providerList(entry.flatrate),
      free: providerList(entry.free),
      ads: providerList(entry.ads),
      rent: providerList(entry.rent),
      buy: providerList(entry.buy),
    }
    const link = safeWatchLink(entry.link)
    const hasProviders = Object.values(groups).some((list) => list.length > 0)
    if (!link && !hasProviders) continue
    watch[code] = {
      ...(link ? { link } : {}),
      ...Object.fromEntries(Object.entries(groups).filter(([, list]) => list.length > 0)),
    }
  }
  return watch
}
