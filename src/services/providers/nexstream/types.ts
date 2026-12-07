/** Public runtime configuration for the NexStream by CodeSpecter embed. */
export interface NexStreamConfig {
  enabled: boolean
  baseUrl: string
  /**
   * The provider documents a domain-locked key inside the iframe URL. A static
   * GitHub Pages build cannot keep this value out of the browser; the deploy
   * pipeline therefore generates this file at build time and never commits it.
   */
  apiKey: string
  generatedAt?: string
  keyExposure?: 'public-iframe-domain-locked'
}

export type NexStreamMediaType = 'movie' | 'tv'

export interface NexStreamEmbedTarget {
  providerId: 'nexstream-codespecter'
  providerName: 'NexStream by CodeSpecter'
  mediaType: NexStreamMediaType
  tmdbId: number
  season?: number
  episode?: number
  url: string
}

export type NexStreamConfigStatus = 'loading' | 'unconfigured' | 'ready' | 'error'

export interface NexStreamConfigState {
  status: NexStreamConfigStatus
  config: NexStreamConfig | null
  error?: string
}
