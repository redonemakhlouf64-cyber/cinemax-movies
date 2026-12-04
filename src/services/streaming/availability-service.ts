import type { PlaybackStatus, StreamingCatalog, TitlePlayback } from './types'

const DATA_ROOT = `${import.meta.env.BASE_URL}data/streaming/`
let catalogPromise: Promise<StreamingCatalog> | null = null

export function getStreamingCatalog(): Promise<StreamingCatalog> {
  if (!catalogPromise) {
    catalogPromise = fetch(`${DATA_ROOT}catalog.json`, { headers: { Accept: 'application/json' } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Streaming catalogue unavailable (${response.status})`)
        return (await response.json()) as StreamingCatalog
      })
      .catch((error) => {
        catalogPromise = null
        throw error
      })
  }
  return catalogPromise
}

export function getTitlePlayback(catalog: StreamingCatalog | null, titleId: string): TitlePlayback | null {
  return catalog?.titles[titleId] ?? null
}

export function isWatchable(catalog: StreamingCatalog | null, titleId: string): boolean {
  const entry = catalog?.titles[titleId]
  return entry?.status === 'INTERNAL_PLAYBACK_ALLOWED' && entry.sources.some((source) => source.status === 'INTERNAL_PLAYBACK_ALLOWED')
}

export function statusLabel(status: PlaybackStatus): string {
  switch (status) {
    case 'INTERNAL_PLAYBACK_ALLOWED':
      return 'Watch inside CINEMAX'
    case 'EXTERNAL_ONLY':
      return 'External viewing only'
    case 'PERMISSION_UNKNOWN':
      return 'Playback permission unknown'
    case 'NOT_AUTHORIZED':
      return 'Not authorised for playback'
    case 'BROKEN':
      return 'Source currently unavailable'
    default:
      return 'Not currently available for internal playback'
  }
}

export function subtitleLanguages(entry: TitlePlayback | null): string[] {
  return entry ? [...new Set(entry.sources.flatMap((source) => source.subtitles.map((track) => track.language)))] : []
}
