import { NEXSTREAM_PROVIDER_ID, NEXSTREAM_PROVIDER_NAME } from './nexstream/embed'

export interface ExternalProviderDescriptor {
  id: string
  name: string
  documentationUrl: string
  mediaTypes: ('movie' | 'tv')[]
  verification: 'provider-hosted'
  note: string
}

/**
 * The registry keeps the existing internal providers separate from external
 * iframe providers. A generated embed URL is not evidence of authorship,
 * licence, or successful playback.
 */
export const EXTERNAL_PROVIDERS: ExternalProviderDescriptor[] = [
  {
    id: NEXSTREAM_PROVIDER_ID,
    name: NEXSTREAM_PROVIDER_NAME,
    documentationUrl: 'https://api.codespecters.com/',
    mediaTypes: ['movie', 'tv'],
    verification: 'provider-hosted',
    note: 'Provider-hosted iframe. CINEMAX does not host or independently verify the stream.',
  },
]

export function getExternalProvider(id: string): ExternalProviderDescriptor | undefined {
  return EXTERNAL_PROVIDERS.find((provider) => provider.id === id)
}
