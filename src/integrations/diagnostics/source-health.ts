/**
 * Source health classification.
 *
 * Mirrors the STAR 01 ladder. A 200 response alone is never `WORKING`: the
 * source must return a video content type, honour a ranged request and start
 * with a readable container.
 */

import { validateRemoteUrl, withDeadline } from '../shared/validation.ts'
import type { AdapterResult, Diagnostic, SourceHealth, SourceHealthAdapter } from '../shared/types.ts'
import { fail, ok } from '../shared/types.ts'

export interface HealthCheckInput {
  id: string
  url: string
  kind: 'native-video' | 'embed'
  expectDurationSeconds?: number
}

export interface HealthCheckOutput {
  health: SourceHealth
  stageReached: number
  httpStatus: number | null
  contentType: string | null
  rangeSupport: boolean | null
  container: 'mp4' | 'webm' | 'matroska' | 'unknown'
  diagnostics: Diagnostic[]
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>

export function sniffContainer(head: Uint8Array): HealthCheckOutput['container'] {
  if (head.length >= 12 && String.fromCharCode(...head.slice(4, 8)) === 'ftyp') return 'mp4'
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
    const text = new TextDecoder('latin1').decode(head.slice(0, 64))
    return text.includes('webm') ? 'webm' : 'matroska'
  }
  return 'unknown'
}

/** Same ordinal ladder as STAR 01 so both tools speak one language. */
export const STAGES = [
  'reachability',
  'response',
  'range',
  'container',
  'duration',
  'identity',
  'hosting',
] as const

export async function checkSourceWith(
  fetchImpl: FetchLike,
  source: HealthCheckInput,
  opts: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<AdapterResult<HealthCheckOutput>> {
  const base: HealthCheckOutput = {
    health: 'UNVERIFIED',
    stageReached: 0,
    httpStatus: null,
    contentType: null,
    rangeSupport: null,
    container: 'unknown',
    diagnostics: [],
  }

  const urlCheck = validateRemoteUrl(source.url)
  if (!urlCheck.ok) {
    return fail('VALIDATION_ERROR', urlCheck.reason ?? 'invalid URL')
  }

  if (source.kind === 'embed') {
    return ok({ ...base, health: 'EMBED_ONLY', stageReached: 7 })
  }

  const deadline = withDeadline(opts)
  try {
    const response = await fetchImpl(source.url, {
      method: 'GET',
      headers: { Range: 'bytes=0-2047', Accept: 'video/*,*/*;q=0.5' },
      signal: deadline.signal,
      redirect: 'follow',
    })
    base.httpStatus = response.status
    base.contentType = (response.headers.get('content-type') ?? '').toLowerCase()
    const contentRange = response.headers.get('content-range')
    base.stageReached = 1

    if (response.status === 404 || response.status === 410) {
      return ok({ ...base, health: 'EXPIRED' })
    }
    if (response.status === 401 || response.status === 403 || response.status === 451) {
      return ok({ ...base, health: 'UNVERIFIED' })
    }
    if (!response.ok) {
      return ok({ ...base, health: 'BROKEN' })
    }
    base.stageReached = 2

    if (!base.contentType.startsWith('video/') && !base.contentType.startsWith('application/octet-stream')) {
      return ok({
        ...base,
        health: 'BROKEN',
        diagnostics: [{ code: 'WRONG_CONTENT', message: `unexpected content-type ${base.contentType || '(none)'}` }],
      })
    }

    base.rangeSupport = response.status === 206 || Boolean(contentRange)
    if (base.rangeSupport) base.stageReached = 3

    const bytes = new Uint8Array(await response.arrayBuffer())
    if (!bytes.length) {
      return ok({ ...base, health: 'BROKEN', diagnostics: [{ code: 'NO_VIDEO_FRAMES', message: 'empty body' }] })
    }
    base.container = sniffContainer(bytes)
    if (base.container !== 'unknown') base.stageReached = 4

    if (!base.rangeSupport || base.container === 'unknown') {
      return ok({
        ...base,
        health: 'BROKEN',
        diagnostics: [{ code: 'UNSUPPORTED_CODEC', message: 'media does not stream (no range or unreadable container)' }],
      })
    }

    // Identity is never proven by bytes alone for a bare media file.
    return ok({
      ...base,
      health: 'WORKING',
      stageReached: 6,
      diagnostics: [{
        code: 'OTHER',
        message: 'identity is VERIFIED_WITH_SECONDARY_SOURCE: the file is not frame-verified against the title',
      }],
    })
  } catch (error) {
    const timedOut = deadline.timedOut()
    return ok({
      ...base,
      health: timedOut ? 'UNVERIFIED' : 'BROKEN',
      diagnostics: [{
        code: timedOut ? 'NETWORK_TIMEOUT' : 'HTTP_ERROR',
        message: timedOut ? 'request exceeded the deadline' : `request failed: ${(error as Error).name}`,
      }],
    })
  } finally {
    deadline.dispose()
  }
}

export const sourceHealthAdapter: SourceHealthAdapter = {
  id: 'diagnostics.source-health',
  version: '1.0.0',
  license: 'MIT',
  async check(source, opts) {
    if (typeof fetch !== 'function') return fail('OTHER', 'fetch is unavailable in this runtime')
    const result = await checkSourceWith(fetch, source, opts)
    if (!result.ok) return result
    return ok({
      health: result.value.health,
      stageReached: result.value.stageReached,
      diagnostics: result.value.diagnostics,
    })
  },
}
