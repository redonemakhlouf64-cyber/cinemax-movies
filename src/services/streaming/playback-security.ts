import type { PlaybackSource } from './types'

const ALLOWED_MEDIA_HOSTS = ['archive.org', 'download.blender.org']

export function isSafeMediaUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return false
    return ALLOWED_MEDIA_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
  } catch {
    return false
  }
}

export function sanitizeSource(source: PlaybackSource): PlaybackSource | null {
  if (!isSafeMediaUrl(source.url)) return null
  if (source.embedding !== 'native') return null
  if (source.status !== 'INTERNAL_PLAYBACK_ALLOWED') return null
  return {
    ...source,
    subtitles: source.subtitles.filter((track) => track.verified && track.format === 'vtt'),
  }
}

export function displayHost(value: string): string {
  try {
    return new URL(value).hostname
  } catch {
    return ''
  }
}
