/**
 * Quality-option construction for CINEMAX.
 *
 * Options are built only from renditions that actually exist. A single
 * progressive MP4 yields one option, never a fake 1080p/4K ladder. "Auto" is
 * offered only for an adaptive source with more than one rendition.
 */
import { formatBitrate, isDistinctRendition, resolutionFromRendition } from './resolution'
import type { RenditionInput, RenditionResolution } from './resolution'

export type QualityMode = 'auto' | string

export interface QualityRenditionInput extends RenditionInput {
  id?: string
}

export interface QualityOption {
  id: string
  label: string
  detail: string
  height: number | null
  width: number | null
  bitrate: number | null
  codec: string | null
  isAuto: boolean
}

export interface BuildQualityOptionsInput {
  adaptive?: boolean
  includeAuto?: boolean
}

function optionFromRendition(rendition: RenditionResolution, input: QualityRenditionInput): QualityOption {
  const label = rendition.isKnown ? rendition.label : 'Unknown'
  return {
    id: input.id ?? `height-${rendition.shortSide ?? 'unknown'}`,
    label,
    detail: [formatBitrate(rendition.bitrate), rendition.codec].filter((value) => value && value !== '—').join(' · '),
    height: rendition.shortSide,
    width: rendition.width,
    bitrate: rendition.bitrate,
    codec: rendition.codec,
    isAuto: false,
  }
}

/**
 * Build a deterministic, highest-first option list. Duplicate heights keep the
 * highest bitrate. Unknown renditions are dropped rather than guessed.
 */
export function buildQualityOptions(
  renditions: QualityRenditionInput[] | null | undefined,
  input: BuildQualityOptionsInput = {},
): QualityOption[] {
  const byHeight = new Map<number, { option: QualityOption; rendition: RenditionResolution }>()
  for (const rendition of renditions ?? []) {
    const resolved = resolutionFromRendition(rendition)
    if (!isDistinctRendition(resolved)) continue
    const option = optionFromRendition(resolved, rendition)
    const height = option.height as number
    const existing = byHeight.get(height)
    if (!existing || (option.bitrate ?? 0) > (existing.option.bitrate ?? 0)) {
      byHeight.set(height, { option, rendition: resolved })
    }
  }

  const manual = [...byHeight.values()]
    .map((entry) => entry.option)
    .sort((a, b) => (b.height ?? 0) - (a.height ?? 0))

  const includeAuto = (input.includeAuto ?? true) && Boolean(input.adaptive) && manual.length > 1
  if (!includeAuto) return manual
  return [
    {
      id: 'auto',
      label: 'Auto',
      detail: 'Adapts to the connection',
      height: null,
      width: null,
      bitrate: null,
      codec: null,
      isAuto: true,
    },
    ...manual,
  ]
}

/** Resolve a saved preference to a real option. Falls back safely; never invents one. */
export function resolveQualitySelection(options: QualityOption[], preferred: QualityMode | null | undefined): QualityOption | null {
  if (!options.length) return null
  if (preferred === 'auto') return options.find((option) => option.isAuto) ?? options[0]
  if (preferred) {
    const match = options.find((option) => option.id === preferred)
    if (match) return match
  }
  return options.find((option) => option.isAuto) ?? options[0]
}

export function nextQualityOption(options: QualityOption[], currentId: string, direction: 1 | -1 = 1): QualityOption | null {
  if (!options.length) return null
  const index = options.findIndex((option) => option.id === currentId)
  if (index < 0) return resolveQualitySelection(options, currentId)
  const nextIndex = (index + direction + options.length) % options.length
  return options[nextIndex]
}

/**
 * Switching quality should not reset the film. Return a safe position for the
 * new rendition; the player remains responsible for seeking after the switch.
 */
export function positionAfterQualitySwitch(currentTime: number, duration: number): number {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0
  const safeTime = Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0
  return safeDuration ? Math.min(safeTime, safeDuration) : safeTime
}

export function describeQualityOption(option: QualityOption | null): string {
  if (!option) return 'No quality options'
  return option.detail ? `${option.label} · ${option.detail}` : option.label
}
