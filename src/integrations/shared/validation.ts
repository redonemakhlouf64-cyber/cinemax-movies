/**
 * Validation helpers shared by every adapter.
 *
 * The rules here are intentionally narrow: adapters may only fetch https URLs,
 * may not follow into private address space, and always have a deadline.
 */

const ALLOWED_PROTOCOLS = new Set(['https:'])

/** Hosts that must never be contacted by an adapter (SSRF surface). */
const BLOCKED_HOST_PATTERNS: RegExp[] = [
  /^localhost$/i,
  /^0\.0\.0\.0$/,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^\[::1\]$/,
  /^\[?fd[0-9a-f]{2}:/i,
  /metadata\.google\.internal$/i,
]

export interface UrlCheck {
  ok: boolean
  reason?: string
}

export function validateRemoteUrl(value: string): UrlCheck {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return { ok: false, reason: 'not an absolute URL' }
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    return { ok: false, reason: `protocol ${url.protocol} is not allowed` }
  }
  if (url.username || url.password) {
    return { ok: false, reason: 'credentials in URL are not allowed' }
  }
  if (BLOCKED_HOST_PATTERNS.some((pattern) => pattern.test(url.hostname))) {
    return { ok: false, reason: `host ${url.hostname} is blocked` }
  }
  return { ok: true }
}

/** Combine a caller signal with an adapter deadline. */
export function withDeadline(opts: { timeoutMs?: number; signal?: AbortSignal } = {}): {
  signal: AbortSignal
  dispose: () => void
  timedOut: () => boolean
} {
  const timeoutMs = Math.max(250, Math.min(opts.timeoutMs ?? 15_000, 120_000))
  const controller = new AbortController()
  let didTimeout = false
  const timer = setTimeout(() => {
    didTimeout = true
    controller.abort()
  }, timeoutMs)
  const onAbort = () => controller.abort()
  if (opts.signal) {
    if (opts.signal.aborted) controller.abort()
    else opts.signal.addEventListener('abort', onAbort, { once: true })
  }
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timer)
      opts.signal?.removeEventListener('abort', onAbort)
    },
    timedOut: () => didTimeout,
  }
}

/** Decode bytes as UTF-8 and reject anything that is not valid UTF-8. */
export function decodeUtf8(buffer: ArrayBuffer | Uint8Array): { ok: boolean; text?: string; reason?: string } {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  } catch {
    return { ok: false, reason: 'invalid UTF-8 (or a UTF-16 BOM)' }
  }
}

/** Clamp a subtitle offset to a sane range so a bad record cannot shift a whole film. */
export function clampSubtitleOffset(ms: number): number {
  if (!Number.isFinite(ms)) return 0
  return Math.round(Math.max(-30_000, Math.min(30_000, ms)))
}
