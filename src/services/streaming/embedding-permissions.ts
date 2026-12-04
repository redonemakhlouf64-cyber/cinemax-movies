import type { PlaybackSource, StreamingProvider } from './types'

const KNOWN_INTERNAL_PROVIDERS = new Set([
  'internet-archive-public-domain',
  'blender-open-movies',
])

export function providerPermitsInternalPlayback(provider: StreamingProvider): boolean {
  return (
    provider.internalPlayback === true &&
    provider.embedding === true &&
    provider.permittedUsage.includes('streaming') &&
    provider.permittedUsage.includes('embedding') &&
    KNOWN_INTERNAL_PROVIDERS.has(provider.id)
  )
}

export function sourcePermitsInternalPlayback(source: PlaybackSource, provider?: StreamingProvider): boolean {
  if (!provider) return false
  if (!providerPermitsInternalPlayback(provider)) return false
  if (source.status !== 'INTERNAL_PLAYBACK_ALLOWED' || source.authorization !== 'INTERNAL_PLAYBACK_ALLOWED') return false
  if (source.embedding !== 'native') return false
  if (!source.licenseUrl || !source.license || !source.rightsHolder) return false
  return true
}
