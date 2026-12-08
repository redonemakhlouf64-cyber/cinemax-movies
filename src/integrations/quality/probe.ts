/**
 * FFprobe-to-CINEMAX quality contract.
 *
 * The browser cannot inspect a remote file's real decoded dimensions. This
 * module is used by the optional local/GitHub Actions worker, which runs the
 * installed `ffprobe` binary and feeds the JSON output here. The result keeps
 * native and enhanced resolution separate so an upscaler can never be
 * reported as a native source upgrade.
 */

export interface VideoTrackInfo {
  index: number
  codec: string
  width: number
  height: number
  frameRate: number | null
  bitRate: number | null
  pixelFormat: string | null
  displayAspectRatio: string | null
}

export interface AudioTrackInfo {
  index: number
  codec: string
  language: string | null
  channels: number | null
  sampleRate: number | null
  default: boolean
}

export interface SubtitleTrackInfo {
  index: number
  codec: string
  language: string | null
  title: string | null
}

export interface QualityReport {
  valid: boolean
  container: string | null
  durationSeconds: number | null
  video: VideoTrackInfo | null
  audioTracks: AudioTrackInfo[]
  subtitleTracks: SubtitleTrackInfo[]
  nativeResolution: ResolutionClass
  enhancedResolution: ResolutionClass | null
  issues: string[]
  warnings: string[]
}

export type ResolutionClass = 'SD' | 'HD' | 'FHD' | 'QHD' | 'UHD' | 'UNKNOWN'

type UnknownRecord = Record<string, unknown>

function record(value: unknown): UnknownRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as UnknownRecord) : null
}

function numberValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

function integerValue(value: unknown): number | null {
  const parsed = numberValue(value)
  return parsed === null ? null : Math.trunc(parsed)
}

export function parseFrameRate(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value !== 'string') return null
  const [numerator, denominator] = value.split('/').map(Number)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || numerator <= 0 || denominator <= 0) return null
  return numerator / denominator
}

export function classifyResolution(width: number, height: number): ResolutionClass {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 'UNKNOWN'
  const longEdge = Math.max(width, height)
  const shortEdge = Math.min(width, height)
  if (longEdge >= 3840 || shortEdge >= 2160) return 'UHD'
  if (longEdge >= 2560 || shortEdge >= 1440) return 'QHD'
  if (longEdge >= 1920 || shortEdge >= 1080) return 'FHD'
  if (longEdge >= 1280 || shortEdge >= 720) return 'HD'
  return 'SD'
}

export function parseFfprobeJson(input: unknown): QualityReport {
  const root = record(input)
  const streams = root && Array.isArray(root.streams) ? root.streams : []
  const format = root ? record(root.format) : null
  const issues: string[] = []
  const warnings: string[] = []

  if (!root || !Array.isArray(root.streams)) issues.push('ffprobe output does not contain a streams array')

  let video: VideoTrackInfo | null = null
  const audioTracks: AudioTrackInfo[] = []
  const subtitleTracks: SubtitleTrackInfo[] = []

  for (const candidate of streams) {
    const stream = record(candidate)
    if (!stream) continue
    const index = integerValue(stream.index) ?? -1
    const codec = stringValue(stream.codec_name) ?? 'unknown'
    const type = stringValue(stream.codec_type)

    if (type === 'video' && !video) {
      const disposition = record(stream.disposition)
      if (disposition && numberValue(disposition.attached_pic) === 1) continue
      const width = integerValue(stream.width) ?? 0
      const height = integerValue(stream.height) ?? 0
      video = {
        index,
        codec,
        width,
        height,
        frameRate: parseFrameRate(stream.avg_frame_rate ?? stream.r_frame_rate),
        bitRate: numberValue(stream.bit_rate),
        pixelFormat: stringValue(stream.pix_fmt),
        displayAspectRatio: stringValue(stream.display_aspect_ratio),
      }
    } else if (type === 'audio') {
      const disposition = record(stream.disposition)
      audioTracks.push({
        index,
        codec,
        language: stringValue(record(stream.tags)?.language),
        channels: integerValue(stream.channels),
        sampleRate: integerValue(stream.sample_rate),
        default: disposition ? numberValue(disposition.default) === 1 : false,
      })
    } else if (type === 'subtitle') {
      subtitleTracks.push({
        index,
        codec,
        language: stringValue(record(stream.tags)?.language),
        title: stringValue(record(stream.tags)?.title),
      })
    }
  }

  if (!video) issues.push('no video stream found')
  if (video && (video.width <= 0 || video.height <= 0)) issues.push('video stream has no usable dimensions')
  if (!audioTracks.length) warnings.push('no audio stream found; verify whether the source is intentionally silent')

  const duration = format ? numberValue(format.duration) : null
  const container = format ? stringValue(format.format_name) : null
  if (format && duration === null) warnings.push('container duration is missing')

  return {
    valid: issues.length === 0,
    container,
    durationSeconds: duration,
    video,
    audioTracks,
    subtitleTracks,
    nativeResolution: video ? classifyResolution(video.width, video.height) : 'UNKNOWN',
    enhancedResolution: null,
    issues,
    warnings,
  }
}
