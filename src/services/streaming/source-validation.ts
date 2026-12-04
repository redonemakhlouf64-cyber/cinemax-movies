import type { PlaybackSource } from './types'
import { isSafeMediaUrl } from './playback-security'

export interface SourceValidation {
  valid: boolean
  reasons: string[]
}

export function validateSource(source: PlaybackSource): SourceValidation {
  const reasons: string[] = []
  if (source.status !== 'INTERNAL_PLAYBACK_ALLOWED') reasons.push('provider status is not internal-playback allowed')
  if (source.embedding !== 'native') reasons.push('embedding method is not native video')
  if (!isSafeMediaUrl(source.url)) reasons.push('media URL is not an approved HTTPS host')
  if (!source.mimeType) reasons.push('missing media type')
  if (!source.license || !source.licenseUrl) reasons.push('missing licence evidence')
  if (!source.evidence?.checkedAt) reasons.push('missing verification timestamp')
  return { valid: reasons.length === 0, reasons }
}
