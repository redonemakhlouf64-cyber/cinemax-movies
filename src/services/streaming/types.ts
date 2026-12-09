export type PlaybackStatus =
  | 'INTERNAL_PLAYBACK_ALLOWED'
  | 'EXTERNAL_ONLY'
  | 'PERMISSION_UNKNOWN'
  | 'NOT_AUTHORIZED'
  | 'BROKEN'
  | 'UNAVAILABLE'

export type EmbeddingMethod = 'native' | 'iframe'
export type MediaKind = 'movie' | 'series' | 'episode'

export interface AudioTrack {
  id: string
  language: string
  label: string
  default?: boolean
}

export interface SubtitleTrack {
  id: string
  language: string
  label: string
  format: 'vtt'
  kind: 'subtitles' | 'captions'
  url: string
  source: string
  license: string
  attribution?: string
  verified: boolean
  cueCount?: number
  rtl?: boolean
}

export interface StreamingProvider {
  id: string
  name: string
  endpoint: string
  type: string
  license: string
  permittedUsage: string[]
  internalPlayback: boolean
  embedding: boolean
  languages: string[]
  categories: string[]
  reliability: string
  lastSync: string
  lastVerification: string
  errors: string[]
}

export interface PlaybackEvidence {
  itemUrl?: string
  metadataLicense?: string | null
  metadataRights?: string | null
  fileMd5?: string | null
  fileSize?: string | null
  httpStatus?: number
  finalUrl?: string
  contentType?: string
  acceptRanges?: string
  contentRange?: string
  bytesRead?: number
  checkedAt?: string
  error?: string
}

export interface PlaybackSource {
  id: string
  providerId: string
  providerName: string
  type: 'native-video'
  url: string
  mimeType: string
  quality: string
  bytes?: number
  durationSeconds?: number
  license: string
  licenseUrl: string
  rightsHolder: string
  jurisdiction: string
  allowedRegions: string[]
  embedding: EmbeddingMethod
  authorization: PlaybackStatus
  status: PlaybackStatus
  evidence: PlaybackEvidence
  audioTracks: AudioTrack[]
  subtitles: SubtitleTrack[]
  restrictions: string[]
  attribution: string
}

export interface TitlePlayback {
  titleId: string
  status: PlaybackStatus
  sources: PlaybackSource[]
  subtitleLanguages: string[]
  verifiedAt: string
  availabilityNote: string
}

export interface StreamingCatalog {
  version: number
  generatedAt: string
  policy: {
    internalPlaybackRule: string
    externalOnlyRule: string
    unknownPermissionRule: string
    trailerRule: string
  }
  features: {
    nativeVideo: boolean
    resume: boolean
    sourceSelection: boolean
    subtitleSelection: boolean
    subtitleDelay: boolean
    rtlSubtitles: boolean
    audioTrackSelection: boolean
    externalWatchLinks: boolean
  }
  providers: StreamingProvider[]
  titles: Record<string, TitlePlayback>
  stats: {
    configuredFilms: number
    verifiedTitles: number
    verifiedSources: number
    brokenSources: number
    subtitleTracks: number
    subtitleLanguages: string[]
  }
}

export interface PlaybackProgress {
  titleId: string
  sourceId: string
  title: string
  poster?: string
  type: string
  episodeId?: string
  episodeLabel?: string
  seasonNumber?: number
  episodeNumber?: number
  episodeTitle?: string
  position: number
  duration: number
  updatedAt: string
  completed: boolean
}

export interface SubtitlePreferences {
  enabled: boolean
  language: string
  delay: number
  fontSize: 'small' | 'medium' | 'large' | 'xlarge'
  color: string
  background: number
  position: 'bottom' | 'top'
}

export interface PlayerPreferences {
  volume: number
  muted: boolean
  rate: number
  preferredAudio: string
  subtitles: SubtitlePreferences
}
