/**
 * Audio-track selection helpers.
 *
 * CINEMAX's publisher metadata already carries `audioTracks`, but metadata
 * alone is not proof that a player can switch tracks. A track becomes
 * selectable only when the model exposes a real switching handle (a per-track
 * URL or an HLS audio-rendition id). Otherwise the UI must not show a selector.
 */
import type { AudioTrack } from '../streaming/types'

export interface SelectableAudioTrack extends AudioTrack {
  /** Authorized URL for an alternate audio rendition, when the architecture provides one. */
  url?: string
  /** Identifier of the corresponding HLS audio rendition. */
  hlsTrackId?: string
  codec?: string
  channels?: number
  bitrate?: number
}

export const ORIGINAL_AUDIO = 'original'

const LANGUAGE_LABELS: Record<string, string> = {
  ar: 'Arabic',
  en: 'English',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ru: 'Russian',
  tr: 'Turkish',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese',
}

function isHttpUrl(value: string | undefined): boolean {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:'
  } catch {
    return false
  }
}

/** A track is genuinely switchable only with a handle the player can use. */
export function canSwitchAudioTrack(track: SelectableAudioTrack): boolean {
  return isHttpUrl(track.url) || Boolean(track.hlsTrackId?.trim())
}

function validTrack(track: SelectableAudioTrack): boolean {
  return Boolean(track.id?.trim()) && Boolean(track.language?.trim()) && Boolean(track.label?.trim())
}

/**
 * Normalise publisher tracks without inventing any. Invalid entries are
 * dropped, duplicates are removed, and non-switchable metadata is kept only if
 * the caller explicitly asks for metadata tracks.
 */
export function normalizeAudioTracks(
  tracks: SelectableAudioTrack[] | null | undefined,
  options: { includeMetadataOnly?: boolean } = {},
): SelectableAudioTrack[] {
  const seen = new Set<string>()
  const result: SelectableAudioTrack[] = []
  for (const track of tracks ?? []) {
    if (!track || !validTrack(track) || seen.has(track.id)) continue
    if (!options.includeMetadataOnly && !canSwitchAudioTrack(track)) continue
    seen.add(track.id)
    result.push({ ...track })
  }
  return result.sort((a, b) => {
    if (Boolean(a.default) !== Boolean(b.default)) return a.default ? -1 : 1
    return a.language.localeCompare(b.language) || a.label.localeCompare(b.label)
  })
}

/** Selector appears only when there are at least two real, switchable tracks. */
export function shouldShowAudioSelector(tracks: SelectableAudioTrack[] | null | undefined): boolean {
  return normalizeAudioTracks(tracks).length > 1
}

/**
 * Resolve the saved preference. `'original'` (the existing default) means the
 * publisher default track or the first real track. Never returns a phantom.
 */
export function resolveAudioTrack(
  tracks: SelectableAudioTrack[] | null | undefined,
  preferred: string | null | undefined = ORIGINAL_AUDIO,
): SelectableAudioTrack | null {
  const available = normalizeAudioTracks(tracks)
  if (!available.length) return null
  if (preferred && preferred !== ORIGINAL_AUDIO) {
    const exact = available.find((track) => track.id === preferred)
    if (exact) return exact
    const byLanguage = available.find((track) => track.language === preferred)
    if (byLanguage) return byLanguage
  }
  return available.find((track) => track.default) ?? available[0]
}

/** Value persisted by PlaybackContext; `'original'` keeps the publisher default. */
export function audioPreferenceValue(track: SelectableAudioTrack | null): string {
  return track && !track.default ? track.id : ORIGINAL_AUDIO
}

export function nextAudioTrack(
  tracks: SelectableAudioTrack[] | null | undefined,
  currentId: string | null | undefined,
  direction: 1 | -1 = 1,
): SelectableAudioTrack | null {
  const available = normalizeAudioTracks(tracks)
  if (!available.length) return null
  const index = available.findIndex((track) => track.id === currentId)
  if (index < 0) return resolveAudioTrack(available, currentId)
  return available[(index + direction + available.length) % available.length]
}

export function audioLanguageName(language: string): string {
  const code = language.toLowerCase().split(/[-_]/)[0]
  if (LANGUAGE_LABELS[code]) return LANGUAGE_LABELS[code]
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(code)
    return name || language
  } catch {
    return language
  }
}

export function describeAudioTrack(track: SelectableAudioTrack | null): string {
  if (!track) return 'No selectable audio track'
  const extras = [track.codec, track.channels ? `${track.channels} ch` : null]
    .filter(Boolean)
    .join(' · ')
  return extras ? `${audioLanguageName(track.language)} · ${extras}` : audioLanguageName(track.language)
}

/**
 * One-line state for the settings panel. It distinguishes a single publisher
 * track (no selector) from an empty source and from multiple real options.
 */
export function audioTrackSummary(tracks: SelectableAudioTrack[] | null | undefined): string {
  const selectable = normalizeAudioTracks(tracks)
  if (!selectable.length) return 'No audio-track metadata'
  if (selectable.length === 1) return 'One publisher audio track'
  return `${selectable.length} selectable audio tracks`
}
