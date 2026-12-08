/**
 * Subtitle conversion to WebVTT.
 *
 * Pure functions, no DOM, no network. SRT and ASS/SSA in, WebVTT out.
 * Anything unparseable is a diagnostic, never a silently shifted cue.
 */

import { clampSubtitleOffset } from '../shared/validation.ts'
import { fail, ok, type Diagnostic, type SubtitleAdapter } from '../shared/types.ts'

export interface Cue {
  startMs: number
  endMs: number
  text: string
}

const RTL_RANGES = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/

export function isRtlText(text: string): boolean {
  return RTL_RANGES.test(text)
}

function pad(value: number, width = 2): string {
  return String(Math.trunc(value)).padStart(width, '0')
}

export function msToVtt(ms: number): string {
  const clamped = Math.max(0, Math.round(ms))
  const h = Math.floor(clamped / 3_600_000)
  const m = Math.floor((clamped % 3_600_000) / 60_000)
  const s = Math.floor((clamped % 60_000) / 1000)
  const frac = clamped % 1000
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(frac, 3)}`
}

function escapeCueText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    // A literal arrow would be read as a cue terminator by some parsers.
    .replace(/-->/g, '--&gt;')
}

/** `00:00:01,250` or `00:00:01.250` -> 1250 */
function parseClock(value: string): number | null {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(value.trim())
  if (!match) return null
  const [, h, m, s, frac] = match
  const ms = frac ? Number(frac.padEnd(3, '0')) : 0
  return Number(h ?? 0) * 3_600_000 + Number(m) * 60_000 + Number(s) * 1000 + ms
}

export function parseSrt(input: string): { cues: Cue[]; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = []
  const cues: Cue[] = []
  const normalized = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const blocks = normalized.split(/\n{2,}/)

  for (const block of blocks) {
    const lines = block.split('\n').filter((line, index) => !(index === 0 && /^\d+$/.test(line.trim())))
    if (!lines.length) continue
    const timing = lines[0]
    const match = /^\s*(\S+)\s*-->\s*(\S+)/.exec(timing)
    if (!match) {
      if (timing.trim()) diagnostics.push({ code: 'PARSE_ERROR', message: `skipped block without timing: ${timing.slice(0, 40)}` })
      continue
    }
    const startMs = parseClock(match[1])
    const endMs = parseClock(match[2])
    if (startMs === null || endMs === null) {
      diagnostics.push({ code: 'PARSE_ERROR', message: `bad timestamp: ${timing.slice(0, 60)}` })
      continue
    }
    if (endMs <= startMs) {
      diagnostics.push({ code: 'PARSE_ERROR', message: `non-monotonic cue at ${match[1]}` })
      continue
    }
    const text = lines.slice(1).join('\n').trim()
    if (!text) continue
    cues.push({ startMs, endMs, text })
  }
  return { cues, diagnostics }
}

/** ASS/SSA -> cues. Reads the `[Events]` Format line to locate its columns. */
export function parseAss(input: string): { cues: Cue[]; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = []
  const cues: Cue[] = []
  const normalized = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  let columns: string[] = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text']
  let inEvents = false

  for (const rawLine of normalized.split('\n')) {
    const line = rawLine.trim()
    if (/^\[.+]$/.test(line)) {
      inEvents = line.toLowerCase() === '[events]'
      continue
    }
    if (!inEvents) continue
    if (/^format\s*:/i.test(line)) {
      columns = line.slice(line.indexOf(':') + 1).split(',').map((c) => c.trim().toLowerCase())
      continue
    }
    if (!/^dialogue\s*:/i.test(line)) continue

    const payload = line.slice(line.indexOf(':') + 1)
    // Text is always the last column and may itself contain commas.
    const parts = payload.split(',')
    const textIndex = columns.indexOf('text')
    const head = parts.slice(0, textIndex >= 0 ? textIndex : 9)
    const textRaw = parts.slice(textIndex >= 0 ? textIndex : 9).join(',')
    const startIndex = columns.indexOf('start')
    const endIndex = columns.indexOf('end')
    const start = parseClock((head[startIndex >= 0 ? startIndex : 1] ?? '').trim())
    const end = parseClock((head[endIndex >= 0 ? endIndex : 2] ?? '').trim())
    if (start === null || end === null || end <= start) {
      diagnostics.push({ code: 'PARSE_ERROR', message: `bad ASS dialogue timing: ${line.slice(0, 60)}` })
      continue
    }
    const text = textRaw
      .replace(/\{[^}]*\}/g, '') // override tags: \pos, \bord, \an, ...
      .replace(/\\[Nn]/g, '\n')
      .replace(/\\h/g, ' ')
      .trim()
    if (!text) continue
    cues.push({ startMs: start, endMs: end, text })
  }
  return { cues, diagnostics }
}

export function cuesToVtt(cues: Cue[], offsetMs = 0): { vtt: string; rtl: boolean } {
  const offset = clampSubtitleOffset(offsetMs)
  const lines: string[] = ['WEBVTT', '']
  let rtl = false
  for (const cue of cues) {
    const start = Math.max(0, cue.startMs + offset)
    const end = Math.max(start + 1, cue.endMs + offset)
    if (!rtl && isRtlText(cue.text)) rtl = true
    lines.push(`${msToVtt(start)} --> ${msToVtt(end)}`)
    lines.push(escapeCueText(cue.text))
    lines.push('')
  }
  return { vtt: lines.join('\n'), rtl }
}

export function detectSubtitleFormat(input: string): 'srt' | 'ass' | 'vtt' | 'unknown' {
  const head = input.replace(/^\uFEFF/, '').trimStart()
  if (/^WEBVTT/.test(head)) return 'vtt'
  if (/^\[Script Info]/i.test(head) || /\[Events]/i.test(head)) return 'ass'
  if (/^\d+\s*\n\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->/.test(head)) return 'srt'
  if (/^\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->/.test(head)) return 'srt'
  return 'unknown'
}

export function convertSubtitle(
  input: string,
  opts: { offsetMs?: number; language?: string } = {},
): { cues: Cue[]; vtt: string; cueCount: number; rtl: boolean; format: string; diagnostics: Diagnostic[] } | { diagnostics: Diagnostic[]; error: true } {
  const format = detectSubtitleFormat(input)
  if (format === 'unknown') {
    const result = fail('SUBTITLE_ERROR', 'unrecognised subtitle format')
    return { diagnostics: result.diagnostics, error: true }
  }

  let parsed: { cues: Cue[]; diagnostics: Diagnostic[] }
  if (format === 'srt') parsed = parseSrt(input)
  else if (format === 'ass') parsed = parseAss(input)
  else {
    // Already WebVTT: pass through, only applying an offset if requested.
    const cues = parseSrt(input.replace(/^WEBVTT[^\n]*\n/, ''))
    parsed = cues
  }

  if (!parsed.cues.length) {
    return {
      diagnostics: [{ code: 'SUBTITLE_ERROR', message: 'no valid cues parsed', detail: { format } }],
      error: true,
    }
  }

  const { vtt, rtl } = cuesToVtt(parsed.cues, opts.offsetMs ?? 0)
  if (opts.language && rtl && !/^(ar|he|fa|ur|ps)/i.test(opts.language)) {
    parsed.diagnostics.push({
      code: 'OTHER',
      message: `RTL script detected but language is reported as ${opts.language}`,
    })
  }
  return {
    cues: parsed.cues,
    vtt,
    cueCount: parsed.cues.length,
    rtl,
    format,
    diagnostics: parsed.diagnostics,
  }
}

export const subtitleAdapter: SubtitleAdapter = {
  id: 'subtitle.webvtt',
  version: '1.0.0',
  source: 'clean-room (SRT/ASS parsing modelled on public format specs)',
  license: 'MIT',
  supportedInputFormats: ['srt', 'ass', 'ssa', 'vtt'],
  toWebVtt(input, opts) {
    const result = convertSubtitle(input, opts)
    if ('error' in result) return fail('SUBTITLE_ERROR', result.diagnostics[0]?.message ?? 'conversion failed')
    return ok({ vtt: result.vtt, cueCount: result.cueCount, rtl: result.rtl }, result.diagnostics)
  },
}
