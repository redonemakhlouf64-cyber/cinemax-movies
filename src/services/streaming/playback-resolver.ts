import type { PlaybackSource, TitlePlayback } from './types'
import { getProviderAdapter } from './provider-registry'
import { sourcePermitsInternalPlayback } from './embedding-permissions'
import { validateSource } from './source-validation'
import { canPlaySource } from './media-compatibility'

export interface ResolvedPlayback {
  title: TitlePlayback
  sources: PlaybackSource[]
  unavailableReason?: string
}

export function resolvePlayback(title: TitlePlayback | null | undefined, providers: Map<string, Parameters<typeof sourcePermitsInternalPlayback>[1]>): ResolvedPlayback | null {
  if (!title) return null
  const eligible = title.sources
    .filter((source) => {
      const provider = providers.get(source.providerId)
      const adapter = getProviderAdapter(source.providerId)
      return (
        sourcePermitsInternalPlayback(source, provider) &&
        validateSource(source).valid &&
        (adapter?.canPlay(source) ?? true) &&
        canPlaySource(source)
      )
    })
    .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0))
  return {
    title,
    sources: eligible,
    unavailableReason: eligible.length ? undefined : 'No verified, browser-compatible internal source is available for this title.',
  }
}
