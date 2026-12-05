/**
 * Resolution intelligence for CINEMAX playback.
 *
 * This module never trusts a publisher label such as "HD" or "4K-HD". It
 * classifies only real dimensions that come from an HTMLVideoElement
 * (`videoWidth`/`videoHeight`) or from an authorized manifest/rendition record.
 *
 * It does not load a manifest, does not create stream URLs, and does not
 * attempt to bypass DRM. Callers pass in measurements they already have.
 */

export type ResolutionTier = 'unknown' | 'sd' | 'hd' | 'full-hd' | 'qhd' | 'uhd'
export type ResolutionSource = 'measured' | 'manifest' | 'metadata' | 'declared' | 'unknown'
export type ResolutionOrientation = 'landscape' | 'portrait' | 'square' | 'unknown'

export interface ResolutionInfo {
  /** Reported width, or null when unavailable. */
  width: number | null
  /** Reported height, or null when unavailable. */
  height: number | null
  /** min(width, height). Retained for aspect-ratio and portrait reporting. */
  shortSide: number | null
  /** Nominal tier height (480/720/1080/1440/2160), not necessarily a measured side. */
  nominalHeight: number | null
  /** Human label from the allowed set: Unknown, SD, 720p, 1080p, 1440p, 2160p. */
  label: 'Unknown' | 'SD' | '720p' | '1080p' | '1440p' | '2160p'
  tier: ResolutionTier
  /** Where the dimensions came from. Needed to avoid presenting metadata as measured truth. */
  source: ResolutionSource
  orientation: ResolutionOrientation
  aspectRatio: number | null
  megapixels: number | null
  isKnown: boolean
}

export interface RenditionInput {
  width?: number | null
  height?: number | null
  bitrate?: number | null
  codec?: string | null
  frameRate?: number | null
}

export interface RenditionResolution extends ResolutionInfo {
  bitrate: number | null
  codec: string | null
  frameRate: number | null
}

export interface ResolutionClaim {
  verdict: 'match' | 'claim-exceeds-measurement' | 'measurement-exceeds-claim' | 'unknown'
  /** Never "native 4K": dimensions alone cannot prove the source master. */
  nativeStatus: 'verified-matching' | 'mismatch-claim-high' | 'unverifiable'
  claimedHeight: number | null
  measuredHeight: number | null
}

const UNKNOWN: ResolutionInfo = {
  width: null,
  height: null,
  shortSide: null,
  nominalHeight: null,
  label: 'Unknown',
  tier: 'unknown',
  source: 'unknown',
  orientation: 'unknown',
  aspectRatio: null,
  megapixels: null,
  isKnown: false,
}

const TIER_HEIGHTS: Record<Exclude<ResolutionTier, 'unknown'>, number> = {
  sd: 480,
  hd: 720,
  'full-hd': 1080,
  qhd: 1440,
  uhd: 2160,
}

const LABELS: Record<Exclude<ResolutionTier, 'unknown'>, ResolutionInfo['label']> = {
  sd: 'SD',
  hd: '720p',
  'full-hd': '1080p',
  qhd: '1440p',
  uhd: '2160p',
}

/** Dimensions outside this range are treated as unavailable rather than guessed. */
export const MAX_DIMENSION = 16384

function validDimension(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= MAX_DIMENSION
}

export function tierForShortSide(shortSide: number | null): ResolutionTier {
  if (!validDimension(shortSide)) return 'unknown'
  if (shortSide >= 2000) return 'uhd'
  if (shortSide >= 1300) return 'qhd'
  if (shortSide >= 900) return 'full-hd'
  if (shortSide >= 650) return 'hd'
  return 'sd'
}

/**
 * Aspect-aware tiering. A 1920x818 scope frame is a 1080p-class delivery, not
 * 720p, even though its short side is below 900. Width and height must both
 * meet the tier so that 720x480 stays SD and 2560x1080 stays 1080p-class.
 */
export function tierForDimensions(width: number | null | undefined, height: number | null | undefined): ResolutionTier {
  if (!validDimension(width) || !validDimension(height)) return 'unknown'
  const shortSide = Math.min(width, height)
  const longSide = Math.max(width, height)
  if (longSide >= 3840 && shortSide >= 1600) return 'uhd'
  if (longSide >= 2560 && shortSide >= 1300) return 'qhd'
  if (longSide >= 1920 && shortSide >= 800) return 'full-hd'
  if (longSide >= 1280 && shortSide >= 650) return 'hd'
  return 'sd'
}

/**
 * Classify real dimensions. Portrait video is handled symmetrically, so
 * 1080x1920 is 1080p just like 1920x1080.
 */
export function classifyResolution(
  width: number | null | undefined,
  height: number | null | undefined,
  source: ResolutionSource = 'measured',
): ResolutionInfo {
  if (!validDimension(width) || !validDimension(height)) return { ...UNKNOWN, source }

  const shortSide = Math.min(width, height)
  const longSide = Math.max(width, height)
  const tier = tierForDimensions(width, height)
  if (tier === 'unknown') return { ...UNKNOWN, source }

  return {
    width: Math.round(width),
    height: Math.round(height),
    shortSide: Math.round(shortSide),
    nominalHeight: TIER_HEIGHTS[tier],
    label: LABELS[tier],
    tier,
    source,
    orientation: width === height ? 'square' : width > height ? 'landscape' : 'portrait',
    aspectRatio: Number((longSide / shortSide).toFixed(3)),
    megapixels: Number(((width * height) / 1_000_000).toFixed(2)),
    isKnown: true,
  }
}

/** Read dimensions from a real HTML video element. Returns Unknown when nothing is decoded yet. */
export function resolutionFromVideoElement(
  video: Pick<HTMLVideoElement, 'videoWidth' | 'videoHeight'> | null | undefined,
): ResolutionInfo {
  if (!video) return { ...UNKNOWN }
  return classifyResolution(video.videoWidth, video.videoHeight, 'measured')
}

/** Classify an authorized rendition/manifest entry. Missing dimensions stay Unknown. */
export function resolutionFromRendition(rendition: RenditionInput | null | undefined): RenditionResolution {
  const base = classifyResolution(rendition?.width, rendition?.height, 'manifest')
  return {
    ...base,
    bitrate: typeof rendition?.bitrate === 'number' && Number.isFinite(rendition.bitrate) && rendition.bitrate > 0 ? Math.round(rendition.bitrate) : null,
    codec: typeof rendition?.codec === 'string' && rendition.codec.trim() ? rendition.codec.trim() : null,
    frameRate:
      typeof rendition?.frameRate === 'number' && Number.isFinite(rendition.frameRate) && rendition.frameRate > 0
        ? Number(rendition.frameRate.toFixed(3))
        : null,
  }
}

/** Map a marketing or metadata label to an expected height. Unknown labels stay unknown. */
export function claimedHeight(label: string | null | undefined): number | null {
  if (!label) return null
  const value = label.toLowerCase()
  if (/\b(2160p?|4k|uhd)\b/.test(value)) return 2160
  // Streaming UI convention: "2K" is treated as the requested 1440p/QHD tier.
  // DCI 2K (2048x1080) is classified from its real dimensions as 1080p.
  if (/\b(1440p?|qhd|2k)\b/.test(value)) return 1440
  if (/\b(1080p?|fhd|full[\s-]?hd)\b/.test(value)) return 1080
  if (/\b(720p?|hd)\b/.test(value)) return 720
  if (/\b(480p?|sd)\b/.test(value)) return 480
  return null
}

/**
 * Compare a publisher label with measured dimensions.
 *
 * Dimensions cannot prove that a master was authored at that size: a 1080p
 * master can be delivered as a 2160p encode. Therefore `nativeStatus` is
 * "verified-matching" only when the claim matches the measurement, and is
 * still described as matching — never as proof of native production.
 */
export function compareResolutionClaim(
  claim: string | null | undefined,
  measured: ResolutionInfo,
): ResolutionClaim {
  const claimed = claimedHeight(claim)
  const actual = measured.nominalHeight
  if (claimed === null || !measured.isKnown || actual === null) {
    return { verdict: 'unknown', nativeStatus: 'unverifiable', claimedHeight: claimed, measuredHeight: actual }
  }
  if (actual < claimed) {
    return { verdict: 'claim-exceeds-measurement', nativeStatus: 'mismatch-claim-high', claimedHeight: claimed, measuredHeight: actual }
  }
  if (actual > claimed) {
    return { verdict: 'measurement-exceeds-claim', nativeStatus: 'unverifiable', claimedHeight: claimed, measuredHeight: actual }
  }
  return { verdict: 'match', nativeStatus: 'verified-matching', claimedHeight: claimed, measuredHeight: actual }
}

export interface ResolutionChange {
  previous: ResolutionInfo | null
  current: ResolutionInfo
  changed: boolean
  previousHeight: number | null
  currentHeight: number | null
}

/**
 * Track an adaptive-bitrate change. The player should update its displayed
 * quality only when the nominal tier actually changes.
 */
export function trackResolutionChange(previous: ResolutionInfo | null, current: ResolutionInfo): ResolutionChange {
  return {
    previous,
    current,
    changed: previous?.tier !== current.tier,
    previousHeight: previous?.nominalHeight ?? null,
    currentHeight: current.nominalHeight,
  }
}

export function formatResolution(info: ResolutionInfo, options: { dimensions?: boolean } = {}): string {
  if (!info.isKnown) return 'Unknown resolution'
  const dimensions = options.dimensions && info.width && info.height ? ` (${info.width}×${info.height})` : ''
  return `${info.label}${dimensions}`
}

export function formatBitrate(bitsPerSecond: number | null | undefined): string {
  if (typeof bitsPerSecond !== 'number' || !Number.isFinite(bitsPerSecond) || bitsPerSecond <= 0) return '—'
  if (bitsPerSecond >= 1_000_000) return `${(bitsPerSecond / 1_000_000).toFixed(1)} Mbps`
  return `${Math.round(bitsPerSecond / 1000)} kbps`
}

/** True when a rendition is worth offering as a distinct manual choice. */
export function isDistinctRendition(rendition: RenditionResolution): boolean {
  return rendition.isKnown && rendition.shortSide !== null
}
