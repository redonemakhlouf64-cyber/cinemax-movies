import type { AniListGraphQLResponse } from './types'

export interface AniListClientOptions {
  /**
   * AniList is a public GraphQL API and needs no credential for read access.
   * An access token is optional and is only ever sent in an Authorization
   * header — never in a query string, never in an error message.
   */
  accessToken?: string
  endpoint?: string
  fetchImpl?: typeof fetch
  maxRetries?: number
  /** Injected so tests never sleep for a real 429 window. */
  sleepImpl?: (ms: number) => Promise<void>
}

export class AniListApiError extends Error {
  readonly status: number
  /** GraphQL operation name or `graphql`, never a full URL with a token. */
  readonly operation: string

  constructor(status: number, operation: string, message?: string) {
    super(message ?? `AniList request failed (${status}) for ${operation}`)
    this.name = 'AniListApiError'
    this.status = status
    this.operation = operation
  }
}

export interface AniListRequestOptions {
  signal?: AbortSignal
  /** Named operation, used for diagnostics only. */
  operation?: string
  variables?: Record<string, unknown>
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Reads `Retry-After` (seconds) or `X-RateLimit-Reset` (unix seconds) from a
 * rate-limited response. Returns 0 when the server published no wait hint so
 * the caller can fall back to exponential backoff.
 */
export function rateLimitWaitMs(headers: Headers, nowSeconds = Date.now() / 1000): number {
  const retryAfter = Number(headers.get('retry-after'))
  if (Number.isFinite(retryAfter) && retryAfter > 0) return retryAfter * 1000
  const reset = Number(headers.get('x-ratelimit-reset'))
  if (Number.isFinite(reset) && reset > nowSeconds) return (reset - nowSeconds) * 1000
  return 0
}

/** Operation names are caller-supplied labels; strip anything URL-ish. */
function safeOperation(operation: string | undefined): string {
  const value = (operation ?? 'graphql').trim()
  return /^[A-Za-z0-9_.-]{1,64}$/.test(value) ? value : 'graphql'
}

/**
 * Typed AniList GraphQL client.
 *
 * Design rules, all of them deliberate:
 *  - No credential is required for public read access, so nothing is read from
 *    `import.meta.env` and no `VITE_*` secret can ever reach the bundle.
 *  - A token, when supplied, travels only in the Authorization header. Error
 *    messages carry an operation label and a status — never the token, never
 *    the endpoint, never the raw response body.
 *  - 429 is retried using the documented `Retry-After` / `X-RateLimit-Reset`
 *    headers before any backoff, because AniList publishes the exact moment the
 *    window reopens.
 *  - GraphQL-level failures (HTTP 200 with an `errors[]` array) are surfaced as
 *    errors instead of being silently treated as empty data, so a partial
 *    response can never be mistaken for a complete one.
 */
export function createAniListClient(options: AniListClientOptions = {}) {
  const endpoint = options.endpoint ?? 'https://graphql.anilist.co'
  const fetchImpl = options.fetchImpl ?? fetch
  const maxRetries = options.maxRetries ?? 3
  const sleep = options.sleepImpl ?? defaultSleep
  const token = (options.accessToken ?? '').trim()

  async function request<T>(query: string, requestOptions: AniListRequestOptions = {}): Promise<T> {
    const operation = safeOperation(requestOptions.operation)
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    }
    if (token) headers.Authorization = `Bearer ${token}`

    const body = JSON.stringify({ query, variables: requestOptions.variables ?? {} })

    let lastError: unknown
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      let response: Response
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST',
          headers,
          body,
          signal: requestOptions.signal,
        })
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error
        lastError = error
        if (attempt === maxRetries) break
        await sleep(250 * 2 ** attempt)
        continue
      }

      if (response.status === 429) {
        if (attempt === maxRetries) {
          throw new AniListApiError(429, operation, 'AniList rate limit exceeded; retry budget exhausted.')
        }
        const published = rateLimitWaitMs(response.headers)
        await sleep(published > 0 ? published : 1000 * 2 ** attempt)
        continue
      }

      if (response.status >= 500) {
        lastError = new AniListApiError(response.status, operation)
        if (attempt === maxRetries) break
        await sleep(500 * 2 ** attempt)
        continue
      }

      if (!response.ok) {
        // 400/401/403/404 are not transient. Do not retry, do not invent data.
        throw new AniListApiError(response.status, operation)
      }

      let payload: AniListGraphQLResponse<T>
      try {
        payload = (await response.json()) as AniListGraphQLResponse<T>
      } catch {
        throw new AniListApiError(response.status, operation, 'AniList returned a non-JSON response.')
      }

      if (payload.errors?.length) {
        const first = payload.errors[0]
        const status = first?.status ?? 200
        // A response carrying both partial `data` and `errors` is incomplete.
        // Treat it as a failure so callers never publish half a record.
        if (payload.data === null || payload.data === undefined) {
          throw new AniListApiError(status, operation, 'AniList reported a GraphQL error.')
        }
        throw new AniListApiError(status, operation, 'AniList returned a partial response.')
      }

      if (payload.data === null || payload.data === undefined) {
        throw new AniListApiError(200, operation, 'AniList returned no data.')
      }
      return payload.data
    }

    if (lastError instanceof Error) throw lastError
    throw new AniListApiError(0, operation, 'AniList request failed.')
  }

  return { request, endpoint }
}

export type AniListClient = ReturnType<typeof createAniListClient>
