/**
 * Shared adapter contracts.
 *
 * Every integration in CINEMAX talks through one of these shapes so that a
 * failed adapter produces a diagnostic instead of a crash, and so that an
 * adapter can never claim a capability it does not have.
 */

/** Honest capability states. `unknown` is never upgraded to `supported`. */
export type CapabilityState = 'supported' | 'unsupported' | 'unknown'

export type DiagnosticCode =
  | 'OK'
  | 'HTTP_ERROR'
  | 'NETWORK_TIMEOUT'
  | 'ABORTED'
  | 'PROVIDER_UNAVAILABLE'
  | 'EMBED_BLOCKED'
  | 'UNSUPPORTED_CODEC'
  | 'AUDIO_UNSUPPORTED'
  | 'SUBTITLE_ERROR'
  | 'WRONG_CONTENT'
  | 'NO_VIDEO_FRAMES'
  | 'PERMISSION_UNKNOWN'
  | 'NOT_AUTHORIZED'
  | 'PARSE_ERROR'
  | 'VALIDATION_ERROR'
  | 'OTHER'

export interface Diagnostic {
  code: DiagnosticCode
  message: string
  /** Machine-readable extras. Never secrets, never full response bodies. */
  detail?: Record<string, unknown>
}

export type AdapterResult<T> =
  | { ok: true; value: T; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] }

export function ok<T>(value: T, diagnostics: Diagnostic[] = []): AdapterResult<T> {
  return { ok: true, value, diagnostics }
}

export function fail<T = never>(code: DiagnosticCode, message: string, detail?: Record<string, unknown>): AdapterResult<T> {
  return { ok: false, diagnostics: [{ code, message, detail }] }
}

/** Options every network-capable adapter accepts. */
export interface AdapterOptions {
  /** Hard deadline in milliseconds. Adapters must abort, not hang. */
  timeoutMs?: number
  /** Cooperative cancellation. */
  signal?: AbortSignal
}

export interface AdapterMeta {
  /** Adapter implementation version, bumped when output shape changes. */
  version: string
  /** Upstream project this adapter is modelled on, for provenance. */
  source?: string
  /** SPDX identifier of the upstream project, if any. */
  license?: string
}

/**
 * A metadata adapter never invents fields. Missing data is `null`, and the
 * confidence tells the consumer how much to trust what is present.
 */
export type Confidence = 'VERIFIED' | 'VERIFIED_WITH_SECONDARY_SOURCE' | 'REVIEW' | 'UNKNOWN' | 'REJECTED'

export interface MediaMetadata {
  id: string
  kind: 'movie' | 'series' | 'episode' | 'anime'
  title: string
  originalTitle: string | null
  year: number | null
  tmdbId: number | null
  imdbId: string | null
  overview: string | null
  genres: string[]
  originalLanguage: string | null
  runtimeMinutes: number | null
  posterUrl: string | null
  confidence: Confidence
}

export interface MetadataAdapter extends AdapterMeta {
  id: string
  lookup(query: { title: string; year?: number; kind?: MediaMetadata['kind'] }, opts?: AdapterOptions): Promise<AdapterResult<MediaMetadata>>
}

export interface SubtitleAdapter extends AdapterMeta {
  id: string
  supportedInputFormats: readonly string[]
  /** Convert to WebVTT. Throws nothing; failures are diagnostics. */
  toWebVtt(input: string, opts?: { offsetMs?: number; language?: string }): AdapterResult<{ vtt: string; cueCount: number; rtl: boolean }>
}

export interface PlaybackCapabilityAdapter extends AdapterMeta {
  id: string
  /** Never returns `supported` for a codec the host cannot decode. */
  probe(mimeType: string, codecs?: string): CapabilityState
}

export interface QualityMeasurement {
  /** Width/height actually reported by the decoder. */
  width: number | null
  height: number | null
  /** Height bucket derived from measured pixels, never from a provider claim. */
  bucket: 'SD' | 'HD' | 'FHD' | 'UHD' | 'UNKNOWN'
  videoCodec: string | null
  audioCodecs: string[]
  frameRate: number | null
  bitRate: number | null
  durationSeconds: number | null
  /** True only when the measurement came from a decoded stream. */
  measured: boolean
}

export type SourceHealth = 'WORKING' | 'BROKEN' | 'EXPIRED' | 'WRONG_CONTENT' | 'EMBED_ONLY' | 'UNVERIFIED' | 'NO_SOURCE'

export interface SourceHealthAdapter extends AdapterMeta {
  id: string
  check(source: { id: string; url: string; kind: 'native-video' | 'embed' }, opts?: AdapterOptions): Promise<AdapterResult<{ health: SourceHealth; stageReached: number; diagnostics: Diagnostic[] }>>
}
