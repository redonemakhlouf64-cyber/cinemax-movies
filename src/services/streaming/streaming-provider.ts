import type { PlaybackSource, StreamingProvider, SubtitleTrack } from './types'

export interface ProviderAdapter {
  provider: StreamingProvider
  canPlay(source: PlaybackSource): boolean
  subtitleUrl(track: SubtitleTrack): string
  attribution(source: PlaybackSource): string
}

export function createProviderAdapter(provider: StreamingProvider): ProviderAdapter {
  return {
    provider,
    canPlay(source) {
      return provider.internalPlayback && source.providerId === provider.id && source.type === 'native-video'
    },
    subtitleUrl(track) {
      return track.url
    },
    attribution(source) {
      return source.attribution
    },
  }
}
