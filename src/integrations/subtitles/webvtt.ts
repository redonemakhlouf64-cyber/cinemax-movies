/**
 * WebVTT parsing and subtitle normalisation for CINEMAX.
 *
 * This is a clean-room implementation of the public WebVTT timestamp/cue rules.
 * It deliberately supports only text cues that CINEMAX can render safely: cue
 * markup is stripped, malformed timings are rejected and no HTML is executed.
 */

export interface SubtitleCue {
  identifier?: string
  start: number
  end: number
  text: string
  settings?: string
}

export interface ParsedSubtitle {
  valid: boolean
  hasHeader: boolean
  cues: SubtitleCue[]
  errors: string[]
  warnings: string[]
  direction: 'ltr' | 'rtl' | 'mixed'
}

const RTL_CHARACTER = /[\u0591-\u07FF\u0870-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/
const LTR_LETTER = /[A-Za-z\u00C0-\u024F\u0370-\u052F]/

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00A0',
}

function decodeEntities(value: string): string {
  return value
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
      if (entity.startsWith('#x') || entity.startsWith('#X')) {
        const code = Number.parseInt(entity.slice(2), 16)
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
      }
      if (entity.startsWith('#')) {
        const code = Number.parseInt(entity.slice(1), 10)
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
      }
      return NAMED_ENTITIES[entity.toLowerCase()] ?? match
    })
}

function cleanCueText(lines: string[]): string {
  return decodeEntities(
    lines
      .join('\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  ).trim()
}

export function parseTimestamp(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const match = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(trimmed)
  if (!match) return null
  const hours = match[1] === undefined ? 0 : Number(match[1])
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  if (minutes > 59 || seconds > 59) return null
  const fraction = match[4] ? Number(`0.${match[4].padEnd(3, '0')}`) : 0
  return hours * 3600 + minutes * 60 + seconds + fraction
}

export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00:00.000'
  const totalMilliseconds = Math.round(seconds * 1000)
  const hours = Math.floor(totalMilliseconds / 3_600_000)
  const minutes = Math.floor((totalMilliseconds % 3_600_000) / 60_000)
  const secs = Math.floor((totalMilliseconds % 60_000) / 1000)
  const millis = totalMilliseconds % 1000
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`
}

export function detectDirection(text: string): 'ltr' | 'rtl' | 'mixed' {
  const hasRtl = RTL_CHARACTER.test(text)
  const hasLtr = LTR_LETTER.test(text)
  if (hasRtl && hasLtr) return 'mixed'
  if (hasRtl) return 'rtl'
  return 'ltr'
}

function normalizeNewlines(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

export function parseWebVtt(text: string): ParsedSubtitle {
  const normalized = normalizeNewlines(text)
  const errors: string[] = []
  const warnings: string[] = []
  const cues: SubtitleCue[] = []
  const hasHeader = normalized.startsWith('WEBVTT')
  if (!hasHeader) warnings.push('missing WEBVTT header')

  const blocks = normalized.split(/\n{2,}/)
  for (const rawBlock of blocks) {
    const lines = rawBlock.split('\n').filter((line) => line.trim() !== '')
    if (!lines.length) continue
    const first = lines[0].trim()
    if (first.startsWith('WEBVTT') || first.startsWith('NOTE') || first.startsWith('STYLE') || first.startsWith('REGION')) continue

    const timingIndex = lines.findIndex((line) => line.includes('-->'))
    if (timingIndex < 0) {
      warnings.push(`block without timing: ${first.slice(0, 40)}`)
      continue
    }
    const timing = lines[timingIndex]
    const [left, right] = timing.split('-->')
    if (right === undefined) {
      errors.push(`malformed timing: ${timing}`)
      continue
    }
    const endToken = right.trim().split(/\s+/)[0]
    const start = parseTimestamp(left)
    const end = parseTimestamp(endToken)
    if (start === null || end === null) {
      errors.push(`invalid timestamp: ${timing}`)
      continue
    }
    if (end <= start) {
      warnings.push(`non-positive cue duration at ${formatTimestamp(start)}`)
      continue
    }
    const body = cleanCueText(lines.slice(timingIndex + 1))
    if (!body) {
      warnings.push(`empty cue at ${formatTimestamp(start)}`)
      continue
    }
    const settings = right.trim().split(/\s+/).slice(1).join(' ') || undefined
    const identifier = timingIndex > 0 ? lines[0].trim() : undefined
    cues.push(identifier ? { identifier, start, end, text: body, settings } : { start, end, text: body, settings })
  }

  const direction = cues.reduce<'ltr' | 'rtl' | 'mixed'>((current, cue) => {
    const cueDirection = detectDirection(cue.text)
    if (current === 'mixed' || cueDirection === 'mixed') return 'mixed'
    if (current === 'ltr') return cueDirection === 'rtl' ? 'mixed' : 'ltr'
    return cueDirection === 'ltr' ? 'mixed' : 'rtl'
  }, 'ltr')

  return { valid: hasHeader && errors.length === 0 && cues.length > 0, hasHeader, cues, errors, warnings, direction }
}

export function convertSrtToVtt(text: string): string {
  const normalized = normalizeNewlines(text)
  const blocks = normalized.split(/\n{2,}/)
  const output: string[] = ['WEBVTT', '']
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim() !== '')
    if (!lines.length) continue
    let index = 0
    if (/^\d+$/.test(lines[0].trim())) index = 1
    if (!lines[index] || !lines[index].includes('-->')) continue
    const timing = lines[index].replace(/(\d),(\d{3})/g, '$1.$2')
    const body = lines.slice(index + 1).join('\n')
    output.push(timing, body, '')
  }
  return output.join('\n').trimEnd() + '\n'
}

export function shiftCues(cues: SubtitleCue[], offsetSeconds: number): SubtitleCue[] {
  if (!Number.isFinite(offsetSeconds) || offsetSeconds === 0) return cues.map((cue) => ({ ...cue }))
  return cues
    .map((cue) => ({ ...cue, start: cue.start + offsetSeconds, end: cue.end + offsetSeconds }))
    .filter((cue) => cue.end > 0)
    .map((cue) => ({ ...cue, start: Math.max(0, cue.start) }))
}
