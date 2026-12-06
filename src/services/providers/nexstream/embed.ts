import type { NexStreamConfig, NexStreamEmbedTarget, NexStreamMediaType } from './types'

export const NEXSTREAM_PROVIDER_ID = 'nexstream-codespecter' as const
export const NEXSTREAM_PROVIDER_NAME = 'NexStream by CodeSpecter' as const
export const NEXSTREAM_DEFAULT_BASE_URL = 'https://api.codespecters.com'
export const NEXSTREAM_ALLOWED_HOSTS = ['api.codespecters.com'] as const

export type NexStreamValidationCode =
  | 'disabled'
  | 'missing-key'
  | 'invalid-key'
  | 'invalid-base-url'
  | 'invalid-tmdb-id'
  | 'invalid-season'
  | 'invalid-episode'

export class NexStreamValidationError extends Error {
  readonly code: NexStreamValidationCode

  constructor(code: NexStreamValidationCode, message: string) {
    super(message)
    this.name = 'NexStreamValidationError'
    this.code = code
  }
}

/**
 * Accepts only the documented NexStream API origin. This is deliberately
 * stricter than an arbitrary URL check: a typo or malicious env value must not
 * turn the player into an open redirect or leak the provider key elsewhere.
 */
export function normalizeBaseUrl(value: string | undefined | null): string {
  const candidate = (value ?? '').trim() || NEXSTREAM_DEFAULT_BASE_URL
  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    throw new NexStreamValidationError('invalid-base-url', 'NexStream base URL is not a valid URL.')
  }
  if (url.protocol !== 'https:') {
    throw new NexStreamValidationError('invalid-base-url', 'NexStream base URL must use HTTPS.')
  }
  if (!NEXSTREAM_ALLOWED_HOSTS.includes(url.hostname as (typeof NEXSTREAM_ALLOWED_HOSTS)[number])) {
    throw new NexStreamValidationError('invalid-base-url', 'NexStream base URL is not an approved provider host.')
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new NexStreamValidationError('invalid-base-url', 'NexStream base URL must not contain credentials, a query, or a fragment.')
  }
  const path = url.pathname.replace(/\/+$/, '')
  return `${url.origin}${path}`
}

export function isProviderKeyShape(value: string): boolean {
  return /^nx_[A-Za-z0-9_-]{8,}$/.test(value)
}

function positiveInteger(value: number | string, code: NexStreamValidationCode, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new NexStreamValidationError(code, `${label} must be a positive integer.`)
  }
  return parsed
}

export function validateTmdbId(value: number | string): number {
  return positiveInteger(value, 'invalid-tmdb-id', 'TMDB id')
}

export function validateSeason(value: number | string): number {
  return positiveInteger(value, 'invalid-season', 'Season')
}

export function validateEpisode(value: number | string): number {
  return positiveInteger(value, 'invalid-episode', 'Episode')
}

/**
 * Validates a config object loaded from the generated runtime file. The key is
 * never echoed in the thrown error.
 */
export function assertUsableConfig(config: NexStreamConfig | null | undefined): asserts config is NexStreamConfig {
  if (!config?.enabled) throw new NexStreamValidationError('disabled', 'NexStream is not enabled for this build.')
  if (!config.apiKey) throw new NexStreamValidationError('missing-key', 'NexStream API key is not configured.')
  if (!isProviderKeyShape(config.apiKey)) {
    throw new NexStreamValidationError('invalid-key', 'NexStream API key does not match the documented shape.')
  }
  normalizeBaseUrl(config.baseUrl)
}

export function buildMovieEmbedUrl(config: NexStreamConfig, tmdbId: number | string): string {
  assertUsableConfig(config)
  const base = normalizeBaseUrl(config.baseUrl)
  const id = validateTmdbId(tmdbId)
  const url = new URL(`${base}/embed/movie/${id}`)
  url.searchParams.set('apikey', config.apiKey)
  return url.toString()
}

export function buildTvEmbedUrl(
  config: NexStreamConfig,
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
): string {
  assertUsableConfig(config)
  const base = normalizeBaseUrl(config.baseUrl)
  const id = validateTmdbId(tmdbId)
  const seasonNumber = validateSeason(season)
  const episodeNumber = validateEpisode(episode)
  const url = new URL(`${base}/embed/tv/${id}/${seasonNumber}/${episodeNumber}`)
  url.searchParams.set('apikey', config.apiKey)
  return url.toString()
}

export function buildEmbedTarget(
  config: NexStreamConfig,
  mediaType: NexStreamMediaType,
  tmdbId: number | string,
  season?: number | string,
  episode?: number | string,
): NexStreamEmbedTarget {
  if (mediaType === 'movie') {
    return {
      providerId: NEXSTREAM_PROVIDER_ID,
      providerName: NEXSTREAM_PROVIDER_NAME,
      mediaType,
      tmdbId: validateTmdbId(tmdbId),
      url: buildMovieEmbedUrl(config, tmdbId),
    }
  }
  if (season === undefined || episode === undefined) {
    throw new NexStreamValidationError('invalid-season', 'A TV embed requires a season and episode.')
  }
  return {
    providerId: NEXSTREAM_PROVIDER_ID,
    providerName: NEXSTREAM_PROVIDER_NAME,
    mediaType,
    tmdbId: validateTmdbId(tmdbId),
    season: validateSeason(season),
    episode: validateEpisode(episode),
    url: buildTvEmbedUrl(config, tmdbId, season, episode),
  }
}

/**
 * Used only for reports and diagnostics. Never write an unredacted provider URL
 * to a report, commit, log, screenshot, or analytics payload.
 */
export function redactNexStreamUrl(value: string): string {
  try {
    const url = new URL(value)
    if (url.searchParams.has('apikey')) url.searchParams.set('apikey', '[redacted]')
    return url.toString()
  } catch {
    return '[invalid-url]'
  }
}
