/**
 * Playback-progress rules.
 *
 * Progress is stored locally by PlaybackContext (`localStorage`). This module
 * does not invent a backend. It centralises the decisions that were previously
 * spread across the player: when a position is meaningful, when to resume,
 * when to offer Start Over, and how to throttle writes.
 */
import type { PlaybackProgress } from '../streaming/types'

export const MIN_RESUME_SECONDS = 15
export const COMPLETE_RATIO = 0.96
export const END_TAIL_SECONDS = 120
export const MIN_WRITE_INTERVAL_MS = 5000
export const SIGNIFICANT_SEEK_SECONDS = 30

export type ResumeAction = 'resume' | 'start-over'

export interface ResumeDecision {
  action: ResumeAction
  position: number
  reason: 'no-progress' | 'early' | 'completed' | 'near-end' | 'resumable'
  remainingSeconds: number | null
}

function finiteNonNegative(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function nonNegativeInteger(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

/** A position at or beyond this point is treated as finished, never resumed. */
export function completionThreshold(duration: number): number {
  const safe = Number.isFinite(duration) && duration > 0 ? duration : 0
  if (!safe) return Number.POSITIVE_INFINITY
  return Math.max(safe * COMPLETE_RATIO, safe - END_TAIL_SECONDS)
}

export function isNearEnd(position: number, duration: number): boolean {
  return Number.isFinite(position) && Number.isFinite(duration) && duration > 0 && position >= completionThreshold(duration)
}

/** Whether a position is worth persisting at all. */
export function shouldPersistProgress(position: number, duration: number, completed = false): boolean {
  if (completed) return false
  const safePosition = finiteNonNegative(position)
  if (safePosition === null || safePosition < MIN_RESUME_SECONDS) return false
  const safeDuration = finiteNonNegative(duration)
  if (safeDuration === null) return false
  if (safeDuration > 0 && isNearEnd(safePosition, safeDuration)) return false
  return true
}

/** Decide what the player should offer from a stored entry. */
export function resumeDecision(entry: PlaybackProgress | null | undefined): ResumeDecision {
  if (!entry) return { action: 'start-over', position: 0, reason: 'no-progress', remainingSeconds: null }
  const position = finiteNonNegative(entry.position) ?? 0
  const duration = finiteNonNegative(entry.duration) ?? 0
  if (entry.completed) return { action: 'start-over', position: 0, reason: 'completed', remainingSeconds: null }
  if (position < MIN_RESUME_SECONDS) return { action: 'start-over', position: 0, reason: 'early', remainingSeconds: null }
  if (duration > 0 && isNearEnd(position, duration)) {
    return { action: 'start-over', position: 0, reason: 'near-end', remainingSeconds: null }
  }
  return {
    action: 'resume',
    position,
    reason: 'resumable',
    remainingSeconds: duration > position ? duration - position : null,
  }
}

export function progressKey(titleId: string, sourceId: string, episodeId?: string | null): string {
  const base = `${titleId}:${sourceId}`
  return episodeId ? `${base}:${episodeId}` : base
}

function safeText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed && trimmed.length <= max ? trimmed : null
}

function safePoster(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  if (/^https:\/\//i.test(value) || /^\/[^/]/.test(value)) return value
  return undefined
}

/**
 * Whitelist and normalise a stored entry. Unknown fields and invalid numbers
 * are discarded so a corrupted localStorage value cannot inject state.
 */
export function sanitizeProgressEntry(entry: PlaybackProgress | null | undefined): PlaybackProgress | null {
  if (!entry || typeof entry !== 'object') return null
  const titleId = safeText(entry.titleId, 200)
  const sourceId = safeText(entry.sourceId, 200)
  const title = safeText(entry.title, 300)
  const type = safeText(entry.type, 40)
  if (!titleId || !sourceId || !title || !type) return null

  const position = finiteNonNegative(entry.position)
  const duration = finiteNonNegative(entry.duration)
  if (position === null || duration === null) return null

  const updatedAt = typeof entry.updatedAt === 'string' && !Number.isNaN(Date.parse(entry.updatedAt)) ? entry.updatedAt : null
  if (!updatedAt) return null

  const episodeId = safeText(entry.episodeId, 200) ?? undefined
  const episodeLabel = safeText(entry.episodeLabel, 200) ?? undefined
  const episodeTitle = safeText(entry.episodeTitle, 300) ?? undefined
  const seasonNumber = nonNegativeInteger(entry.seasonNumber)
  const episodeNumber = nonNegativeInteger(entry.episodeNumber)
  const poster = safePoster(entry.poster)
  const clamped = duration > 0 ? Math.min(position, duration) : position

  return {
    titleId,
    sourceId,
    title,
    ...(poster ? { poster } : {}),
    type,
    ...(episodeId ? { episodeId } : {}),
    ...(episodeLabel ? { episodeLabel } : {}),
    ...(episodeTitle ? { episodeTitle } : {}),
    ...(seasonNumber !== null ? { seasonNumber } : {}),
    ...(episodeNumber !== null ? { episodeNumber } : {}),
    position: clamped,
    duration,
    updatedAt,
    completed: Boolean(entry.completed),
  }
}

export interface ProgressInput {
  titleId: string
  sourceId: string
  title: string
  type: string
  position: number
  duration?: number
  poster?: string
  episodeId?: string
  episodeLabel?: string
  seasonNumber?: number
  episodeNumber?: number
  episodeTitle?: string
  completed?: boolean
  now?: Date
}

export function createProgressEntry(input: ProgressInput): PlaybackProgress | null {
  return sanitizeProgressEntry({
    titleId: input.titleId,
    sourceId: input.sourceId,
    title: input.title,
    type: input.type,
    position: input.position,
    duration: input.duration ?? 0,
    ...(input.poster ? { poster: input.poster } : {}),
    ...(input.episodeId ? { episodeId: input.episodeId } : {}),
    ...(input.episodeLabel ? { episodeLabel: input.episodeLabel } : {}),
    ...(input.seasonNumber !== undefined ? { seasonNumber: input.seasonNumber } : {}),
    ...(input.episodeNumber !== undefined ? { episodeNumber: input.episodeNumber } : {}),
    ...(input.episodeTitle ? { episodeTitle: input.episodeTitle } : {}),
    completed: Boolean(input.completed),
    updatedAt: (input.now ?? new Date()).toISOString(),
  })
}

/**
 * Throttle writes. A forced write (pause, pagehide, seek end) always passes.
 * Normal playback writes at most once per interval, plus immediately after a
 * significant seek so an interrupted session is not lost.
 */
export function shouldWriteProgress(
  previousPosition: number | null,
  nextPosition: number,
  lastSavedAt: number | null,
  now: number,
  options: { force?: boolean; intervalMs?: number; significantSeekSeconds?: number } = {},
): boolean {
  if (options.force) return true
  const interval = options.intervalMs ?? MIN_WRITE_INTERVAL_MS
  if (!Number.isFinite(nextPosition) || nextPosition < 0) return false
  if (lastSavedAt === null || !Number.isFinite(lastSavedAt)) return true
  if (now - lastSavedAt >= interval) return true
  const threshold = options.significantSeekSeconds ?? SIGNIFICANT_SEEK_SECONDS
  if (previousPosition !== null && Math.abs(nextPosition - previousPosition) >= threshold) return true
  return false
}

/** Safer parse for the localStorage map. Invalid entries are dropped, not repaired by guessing. */
export function parseProgressMap(raw: string | null | undefined): Record<string, PlaybackProgress> {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: Record<string, PlaybackProgress> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const entry = sanitizeProgressEntry(value as PlaybackProgress)
      if (entry) result[key] = entry
    }
    return result
  } catch {
    return {}
  }
}

export function formatProgressTime(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = total % 60
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
    : `${minutes}:${String(rest).padStart(2, '0')}`
}
