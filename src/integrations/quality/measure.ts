/**
 * Quality measurement from FFprobe output.
 *
 * The only source of a resolution claim in CINEMAX. A provider's "1080p" string
 * is never used: `bucket` is derived from measured pixels, and `measured` is
 * false when the input did not come from a decoded probe.
 */

import { ok, fail, type QualityMeasurement, type AdapterResult } from '../shared/types.ts'

export type QualityBucket = QualityMeasurement['bucket']

export function bucketForHeight(height: number | null): QualityBucket {
  if (height === null || !Number.isFinite(height) || height <= 0) return 'UNKNOWN'
  if (height >= 2000) return 'UHD'
  if (height >= 1000) return 'FHD'
  if (height >= 700) return 'HD'
  return 'SD'
}

interface FfprobeStream {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  avg_frame_rate?: string
  bit_rate?: string
}

interface FfprobeDocument {
  streams?: FfprobeStream[]
  format?: { duration?: string; bit_rate?: string }
}

function parseRate(value: string | undefined): number | null {
  if (!value) return null
  const [num, den] = value.split('/')
  const n = Number(num)
  const d = den === undefined ? 1 : Number(den)
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return null
  return Math.round((n / d) * 1000) / 1000
}

function num(value: string | undefined): number | null {
  if (value === undefined) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** Parse `ffprobe -print_format json -show_streams -show_format` output. */
export function measurementFromFfprobe(json: unknown): AdapterResult<QualityMeasurement> {
  if (typeof json !== 'object' || json === null) {
    return fail('PARSE_ERROR', 'ffprobe output is not an object')
  }
  const doc = json as FfprobeDocument
  const streams = Array.isArray(doc.streams) ? doc.streams : []
  const video = streams.find((s) => s.codec_type === 'video')
  if (!video) {
    return fail('NO_VIDEO_FRAMES', 'ffprobe reported no video stream')
  }
  const audioCodecs = streams
    .filter((s) => s.codec_type === 'audio' && s.codec_name)
    .map((s) => s.codec_name as string)
  const height = typeof video.height === 'number' && video.height > 0 ? video.height : null
  const width = typeof video.width === 'number' && video.width > 0 ? video.width : null

  return ok({
    width,
    height,
    bucket: bucketForHeight(height),
    videoCodec: video.codec_name ?? null,
    audioCodecs,
    frameRate: parseRate(video.avg_frame_rate),
    bitRate: num(doc.format?.bit_rate) ?? num(video.bit_rate),
    durationSeconds: num(doc.format?.duration),
    measured: true,
  })
}

/**
 * Compare a provider quality claim with a measurement.
 * Returns the claim that may be displayed: never higher than measured.
 */
export function honestQualityLabel(claim: string | null, measured: QualityMeasurement): QualityBucket {
  if (!measured.measured || !measured.height) return 'UNKNOWN'
  const bucket = measured.bucket
  if (!claim) return bucket
  const order: QualityBucket[] = ['UNKNOWN', 'SD', 'HD', 'FHD', 'UHD']
  const claimBucket = normaliseClaim(claim)
  if (claimBucket === 'UNKNOWN') return bucket
  return order.indexOf(claimBucket) <= order.indexOf(bucket) ? claimBucket : bucket
}

function normaliseClaim(claim: string): QualityBucket {
  const value = claim.toLowerCase()
  if (/2160|4k|uhd/.test(value)) return 'UHD'
  if (/1080|fhd|full/.test(value)) return 'FHD'
  if (/720|hd/.test(value)) return 'HD'
  if (/480|360|sd|standard/.test(value)) return 'SD'
  return 'UNKNOWN'
}
