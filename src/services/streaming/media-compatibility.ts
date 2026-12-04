import type { PlaybackSource } from './types'

export function canPlaySource(source: PlaybackSource): boolean {
  if (typeof document === 'undefined') return true
  const video = document.createElement('video')
  return video.canPlayType(source.mimeType) !== '' || video.canPlayType('video/mp4') !== ''
}

export function sourceLabel(source: PlaybackSource): string {
  const size = source.bytes ? `${(source.bytes / 1_000_000).toFixed(0)} MB` : ''
  return [source.providerName, source.quality, size].filter(Boolean).join(' · ')
}
