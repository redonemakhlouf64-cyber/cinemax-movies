export const NEXSTREAM_DEFAULT_BASE_URL = 'https://api.codespecters.com'
export const NEXSTREAM_ALLOWED_HOSTS = ['api.codespecters.com']

export function normalizeBaseUrl(value) {
  const candidate = String(value ?? '').trim() || NEXSTREAM_DEFAULT_BASE_URL
  let url
  try {
    url = new URL(candidate)
  } catch {
    throw new Error('NexStream base URL is not a valid URL.')
  }
  if (url.protocol !== 'https:') throw new Error('NexStream base URL must use HTTPS.')
  if (!NEXSTREAM_ALLOWED_HOSTS.includes(url.hostname)) throw new Error('NexStream base URL is not an approved provider host.')
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('NexStream base URL must not contain credentials, a query, or a fragment.')
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`
}

export function isProviderKeyShape(value) {
  return /^nx_[A-Za-z0-9_-]{8,}$/.test(String(value ?? '').trim())
}

function positiveInt(value, label) {
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new Error(`${label} must be a positive integer.`)
  return parsed
}

export function buildEmbedUrl({ baseUrl, apiKey, mediaType, tmdbId, season, episode }) {
  const base = normalizeBaseUrl(baseUrl)
  if (!isProviderKeyShape(apiKey)) throw new Error('NexStream API key does not match the documented shape.')
  const id = positiveInt(tmdbId, 'TMDB id')
  if (mediaType === 'movie') {
    const url = new URL(`${base}/embed/movie/${id}`)
    url.searchParams.set('apikey', apiKey)
    return url.toString()
  }
  if (mediaType === 'tv') {
    const seasonNumber = positiveInt(season, 'Season')
    const episodeNumber = positiveInt(episode, 'Episode')
    const url = new URL(`${base}/embed/tv/${id}/${seasonNumber}/${episodeNumber}`)
    url.searchParams.set('apikey', apiKey)
    return url.toString()
  }
  throw new Error('Media type must be movie or tv.')
}

export function redactProviderUrl(value) {
  try {
    const url = new URL(value)
    if (url.searchParams.has('apikey')) url.searchParams.set('apikey', '[redacted]')
    return url.toString()
  } catch {
    return '[invalid-url]'
  }
}
