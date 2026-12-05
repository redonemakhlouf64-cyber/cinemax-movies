#!/usr/bin/env node
// OpenSubtitles REST API v1 provider adapter — build-time subtitle discovery.
//
// CINEMAX is a static GitHub Pages site with no server, so subtitles are
// fetched at build time and written to public/subtitles/ as static VTT files,
// exactly like the existing Blender/Sintel tracks. The browser never calls
// OpenSubtitles directly.
//
// ════════════════════════════════════════════════════════════════════════
// EXACT API REQUIREMENTS (verified against OpenSubtitles docs, 2026-10)
// ════════════════════════════════════════════════════════════════════════
// Base URL      : https://api.opensubtitles.com/api/v1
//                 (VIP: https://vip-api.opensubtitles.com/api/v1)
//
// Required headers on EVERY request:
//   Api-Key      : application key from the app-developer profile on
//                  opensubtitles.com. Missing  -> HTTP 403
//                  "You cannot consume this service".
//   User-Agent   : descriptive "AppName vX.Y.Z". Missing -> HTTP 403
//                  "User agent required". Library-default agents are blocked.
//   Accept       : application/json
//
// User token (Authorization: Bearer <token>):
//   Obtained from POST /login. REQUIRED for POST /download and any
//   user-scoped endpoint. Anonymous endpoints (GET /subtitles, GET /features,
//   GET /infos) need only Api-Key. Token is valid 24 HOURS - cache and reuse
//   until expiry or a 401, do not call /login per run.
//
// Rate limits:
//   Search / general API : 5 requests/second per IP (free tier)
//                          50 rps on paid plans
//   POST /login          : 1 request/second per IP (also 10/min, 30/hr)
//   Autocomplete         : must not exceed 40 requests per 10 seconds
//   POST /download       : 5 downloads/day per IP per key when anonymous
//                          (requires "allow anonymous downloads" enabled in
//                          key settings, otherwise 401); logged-in users use
//                          their own allowance (VIP: 1000/day)
//   Generated file URL   : served via Varnish at 6 rps, separate from API
//                          limits. Expires in 3 HOURS - never cache the URL.
//   Counters reset at midnight (reset_time_utc), not a rolling 24h.
//   Same file_id + params re-requested within 3h is not counted again.
//
// Response headers to honour: x-ratelimit-limit-second,
//   x-ratelimit-remaining-second, ratelimit-limit, ratelimit-remaining,
//   ratelimit-reset. On HTTP 429 wait and retry once.
//
// GET REQUIRED BEFORE USE:
//   export OPENSUBTITLES_API_KEY="..."     (application key)
//   export OPENSUBTITLES_USERNAME="..."    (optional, for /login token)
//   export OPENSUBTITLES_PASSWORD="..."
// ════════════════════════════════════════════════════════════════════════

const BASE = process.env.OPENSUBTITLES_BASE_URL ?? 'https://api.opensubtitles.com/api/v1'
const API_KEY = process.env.OPENSUBTITLES_API_KEY ?? ''
const USERNAME = process.env.OPENSUBTITLES_USERNAME ?? ''
const PASSWORD = process.env.OPENSUBTITLES_PASSWORD ?? ''
const USER_AGENT = process.env.OPENSUBTITLES_USER_AGENT ?? 'CINEMAX v2.0.0'

/** True when the environment carries everything needed to call the API. */
export function isConfigured() {
  return API_KEY.length > 0
}

/** Why the provider is unavailable — surfaced instead of failing silently. */
export function configurationStatus() {
  if (!API_KEY) return 'OPENSUBTITLES_API_KEY not set'
  return null
}

function headers({ token = null, json = false } = {}) {
  const out = { 'Api-Key': API_KEY, 'User-Agent': USER_AGENT, Accept: 'application/json' }
  if (json) out['Content-Type'] = 'application/json'
  if (token) out.Authorization = `Bearer ${token}`
  return out
}

/** Waits until the current rate-limit second has budget left. */
async function respectRateLimit(response) {
  const remaining = Number(response.headers.get('x-ratelimit-remaining-second'))
  if (Number.isFinite(remaining) && remaining <= 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
}

async function request(path, { method = 'GET', body = null, token = null, retries = 1 } = {}) {
  const url = path.startsWith('http') ? path : `${BASE}${path}`
  const response = await fetch(url, {
    method,
    headers: headers({ token, json: Boolean(body) }),
    body: body ? JSON.stringify(body) : undefined,
  })
  await respectRateLimit(response)
  if (response.status === 429 && retries > 0) {
    await new Promise((resolve) => setTimeout(resolve, 2000))
    return request(path, { method, body, token, retries: retries - 1 })
  }
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`OpenSubtitles ${method} ${path} -> ${response.status} ${text.slice(0, 200)}`)
  }
  return response.json()
}

/**
 * Exchanges credentials for a 24-hour user token.
 * Login is expensive: 1 req/sec per IP, and credentials must not be retried
 * in a loop (401 means stop immediately).
 */
export async function login() {
  if (!USERNAME || !PASSWORD) return null
  const data = await request('/login', { method: 'POST', body: { username: USERNAME, password: PASSWORD } })
  return data?.token ?? null
}

/**
 * Searches subtitles for a title.
 * @param {{query?: string, imdbId?: string, languages?: string, seasonNumber?: number, episodeNumber?: number}} params
 */
export async function searchSubtitles(params, token = null) {
  const search = new URLSearchParams()
  if (params.query) search.set('query', params.query)
  if (params.imdbId) search.set('imdb_id', String(params.imdbId).replace(/^tt/, ''))
  if (params.languages) search.set('languages', params.languages)
  if (params.seasonNumber != null) search.set('season_number', String(params.seasonNumber))
  if (params.episodeNumber != null) search.set('episode_number', String(params.episodeNumber))
  const query = search.toString()
  const data = await request(`/subtitles?${query}`, { token })
  return (data?.data ?? []).map((entry) => {
    const attrs = entry.attributes ?? {}
    return {
      id: entry.id,
      language: attrs.language,
      release: attrs.release,
      downloadCount: attrs.download_count ?? 0,
      hearingImpaired: Boolean(attrs.hearing_impaired),
      fromTrusted: Boolean(attrs.from_trusted),
      url: attrs.url ?? null,
      fileHash: attrs.file_hash ?? null,
      fileName: attrs.file_name ?? null,
    }
  })
}

/**
 * Requests a temporary download URL for a subtitle file.
 * Requires BOTH Api-Key and Authorization. The returned link expires in
 * 3 hours and must never be cached; the download counter increments here,
 * not on the file fetch.
 */
export async function requestDownload(fileId, token) {
  if (!token) throw new Error('OpenSubtitles /download requires a user token from /login')
  const data = await request('/download', { method: 'POST', body: { file_id: fileId }, token })
  return { link: data?.link, remaining: data?.remaining, resetTimeUtc: data?.reset_time_utc }
}

/** Downloads the actual subtitle bytes from a temporary link (6 rps limit). */
export async function fetchSubtitleFile(link) {
  const response = await fetch(link, { headers: { 'User-Agent': USER_AGENT } })
  if (!response.ok) throw new Error(`subtitle file fetch -> ${response.status}`)
  return response.text()
}

/**
 * Safety gate: OpenSubtitles content is community-uploaded and is NOT
 * automatically licensed for redistribution. CINEMAX must only store files
 * whose licence permits republication, and must record provenance.
 * This gate defaults to REJECT so no file is ever stored implicitly.
 */
export function acceptsForRedistribution(subtitle) {
  const allowed = new Set(process.env.OPENSUBTITLES_ALLOWED_LICENCES?.split(',') ?? [])
  if (allowed.size === 0) return { ok: false, reason: 'no OPENSUBTITLES_ALLOWED_LICENCES configured' }
  const licence = subtitle.license ?? ''
  if (!allowed.has(licence)) return { ok: false, reason: `licence "${licence}" not on allow-list` }
  return { ok: true, reason: null }
}
