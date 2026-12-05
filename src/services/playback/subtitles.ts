/**
 * Subtitle validation and selection.
 *
 * Only verified WebVTT tracks supplied by an authorized source may be offered.
 * A track is considered broken until its file parses as valid WebVTT; callers
 * should fetch and validate before presenting it as available.
 */
import type { SubtitleTrack } from '../streaming/types'

export interface SubtitleCue {
  start: number
  end: number
  text: string
}

export interface VttValidation {
  valid: boolean
  cues: SubtitleCue[]
  cueCount: number
  duration: number | null
  errors: string[]
  warnings: string[]
}

export const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv', 'ckb', 'ku'])
export const SUBTITLE_TARGETS = ['ar', 'en', 'fr'] as const
export const MAX_VTT_BYTES = 5_000_000

const LANGUAGE_LABELS: Record<string, string> = {
  ar: 'العربية',
  en: 'English',
  fr: 'Français',
  es: 'Español',
  de: 'Deutsch',
  it: 'Italiano',
  pt: 'Português',
  ru: 'Русский',
  tr: 'Türkçe',
}

function normalizeLanguage(language: string): string {
  return language.toLowerCase().split(/[-_]/)[0]
}

export function isRtlSubtitleLanguage(language: string, explicit?: boolean): boolean {
  if (typeof explicit === 'boolean') return explicit
  return RTL_LANGUAGES.has(normalizeLanguage(language))
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
  }
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (match, name: string) => named[name.toLowerCase()] ?? match)
}

/** Strip WebVTT/HTML markup while keeping intentional line breaks. */
export function sanitizeCueText(value: string): string {
  return decodeEntities(
    value
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?[^>]+>/g, '')
      .replace(/\{\\[^}]+\}/g, ''),
  )
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

function parseTimestamp(value: string): number | null {
  const clock = value.trim().replace(',', '.')
  const parts = clock.split(':')
  if (parts.length < 2 || parts.length > 3) return null
  const secondsPart = parts.pop() as string
  const minutesPart = parts.pop() as string
  const hoursPart = parts.pop() ?? '0'
  if (!/^\d{2}(\.\d{1,3})?$/.test(secondsPart)) return null
  if (!/^\d{1,2}$/.test(minutesPart) || !/^\d{1,2}$/.test(hoursPart)) return null
  const seconds = Number(secondsPart)
  const minutes = Number(minutesPart)
  const hours = Number(hoursPart)
  if (minutes > 59 || seconds >= 60) return null
  return hours * 3600 + minutes * 60 + seconds
}

const TIMING = /^(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})(?:\s+.*)?$/

/**
 * Parse and validate a WebVTT document. Invalid timing, a missing header, or
 * zero usable cues makes the track unusable.
 */
export function validateVtt(input: string | null | undefined): VttValidation {
  const errors: string[] = []
  const warnings: string[] = []
  if (typeof input !== 'string' || !input.trim()) {
    return { valid: false, cues: [], cueCount: 0, duration: null, errors: ['Subtitle file is empty'], warnings }
  }
  if (input.length > MAX_VTT_BYTES) {
    return { valid: false, cues: [], cueCount: 0, duration: null, errors: ['Subtitle file exceeds the 5 MB safety limit'], warnings }
  }

  const normalized = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  const firstContent = lines.find((line) => line.trim() !== '')
  if (!firstContent || !/^WEBVTT(?:\s|$)/i.test(firstContent.trim())) {
    return { valid: false, cues: [], cueCount: 0, duration: null, errors: ['Missing WEBVTT signature'], warnings }
  }
  if (!/^WEBVTT(?:\s|$)/.test(firstContent.trim())) warnings.push('WEBVTT signature should be uppercase')

  const cues: SubtitleCue[] = []
  let malformed = 0
  const blocks = normalized.split(/\n{2,}/)

  for (const block of blocks) {
    const blockLines = block.split('\n').filter((line) => line.trim() !== '')
    if (!blockLines.length) continue
    const first = blockLines[0].trim()
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/i.test(first)) continue

    const timingIndex = blockLines.findIndex((line) => line.includes('-->'))
    if (timingIndex < 0) {
      malformed += 1
      continue
    }
    const match = TIMING.exec(blockLines[timingIndex].trim())
    if (!match) {
      malformed += 1
      continue
    }
    const start = parseTimestamp(match[1])
    const end = parseTimestamp(match[2])
    if (start === null || end === null || end <= start) {
      malformed += 1
      continue
    }
    const text = sanitizeCueText(blockLines.slice(timingIndex + 1).join('\n'))
    if (!text) {
      warnings.push(`Cue at ${match[1]} has no text`)
      continue
    }
    cues.push({ start, end, text })
  }

  if (malformed) errors.push(`${malformed} malformed cue block(s)`)
  if (!cues.length) errors.push('No usable cues found')

  cues.sort((a, b) => a.start - b.start || a.end - b.end)
  const duration = cues.length ? Math.max(...cues.map((cue) => cue.end)) : null
  return { valid: errors.length === 0 && cues.length > 0, cues, cueCount: cues.length, duration, errors, warnings }
}

/** Convenience parser for callers that only need the cues. */
export function parseVttCues(text: string): SubtitleCue[] {
  return validateVtt(text).cues
}

function isSafeSubtitleUrl(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  if (/^https:\/\//i.test(trimmed)) return true
  if (/^http:\/\//i.test(trimmed)) return false
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return false
  return true
}

export interface SubtitleTrackValidation {
  usable: boolean
  reasons: string[]
}

/** Structural checks only; call validateVtt on the fetched file for content checks. */
export function validateSubtitleTrack(track: SubtitleTrack | null | undefined): SubtitleTrackValidation {
  const reasons: string[] = []
  if (!track) return { usable: false, reasons: ['No track'] }
  if (!track.verified) reasons.push('Track is not verified')
  if (track.format !== 'vtt') reasons.push('Track is not WebVTT')
  if (!track.id?.trim()) reasons.push('Missing track id')
  if (!track.language?.trim()) reasons.push('Missing language')
  if (!track.label?.trim()) reasons.push('Missing label')
  if (!track.url || !isSafeSubtitleUrl(track.url)) reasons.push('Unsafe or missing subtitle URL')
  if (!track.license?.trim()) reasons.push('Missing licence')
  return { usable: reasons.length === 0, reasons }
}

/** Only structurally valid verified tracks; broken file contents are filtered by validateVtt. */
export function usableSubtitleTracks(tracks: SubtitleTrack[] | null | undefined): SubtitleTrack[] {
  const seen = new Set<string>()
  return (tracks ?? []).filter((track) => {
    if (!validateSubtitleTrack(track).usable || seen.has(track.id)) return false
    seen.add(track.id)
    return true
  })
}

export interface SubtitlePreference {
  enabled: boolean
  language: string
}

/**
 * Pick a real track. Falls back to English, then Arabic, then French, then the
 * first verified track. Returns null when subtitles are off or nothing exists.
 */
export function selectSubtitleTrack(
  tracks: SubtitleTrack[] | null | undefined,
  preference: SubtitlePreference,
): SubtitleTrack | null {
  if (!preference.enabled) return null
  const available = usableSubtitleTracks(tracks)
  if (!available.length) return null
  const language = normalizeLanguage(preference.language)
  return (
    available.find((track) => normalizeLanguage(track.language) === language) ??
    available.find((track) => normalizeLanguage(track.language) === 'en') ??
    available.find((track) => normalizeLanguage(track.language) === 'ar') ??
    available.find((track) => normalizeLanguage(track.language) === 'fr') ??
    available[0]
  )
}

export function subtitleDirection(track: Pick<SubtitleTrack, 'language' | 'rtl'>): 'rtl' | 'ltr' {
  return isRtlSubtitleLanguage(track.language, track.rtl) ? 'rtl' : 'ltr'
}

/**
 * Shift cue timings for a user delay. Positive delay displays subtitles later,
 * matching the existing player's `time - delay` comparison.
 */
export function shiftCues(cues: SubtitleCue[], delaySeconds: number): SubtitleCue[] {
  if (!Number.isFinite(delaySeconds) || delaySeconds === 0) return cues.map((cue) => ({ ...cue }))
  return cues.map((cue) => ({ ...cue, start: cue.start + delaySeconds, end: cue.end + delaySeconds }))
}

/** Binary search for the cue active at a playback time. */
export function findActiveCue(cues: SubtitleCue[], time: number): SubtitleCue | null {
  if (!Number.isFinite(time) || !cues.length) return null
  let low = 0
  let high = cues.length - 1
  while (low <= high) {
    const mid = (low + high) >> 1
    const cue = cues[mid]
    if (time < cue.start) high = mid - 1
    else if (time > cue.end) low = mid + 1
    else return cue
  }
  return null
}

export function subtitleLanguageName(language: string): string {
  const code = normalizeLanguage(language)
  return LANGUAGE_LABELS[code] ?? language
}
