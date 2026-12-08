/**
 * Cross-provider identity matching.
 *
 * CINEMAX must not merge two films because their titles happen to look alike.
 * This module treats a shared external ID as decisive, treats a conflicting ID
 * as a rejection and only allows fuzzy matching when title, year and media type
 * are all compatible.
 */

export type MediaIdentityType = 'movie' | 'series' | 'anime'

export interface ExternalIds {
  tmdbId?: string
  imdbId?: string
  anilistId?: string
  malId?: string
  tvdbId?: string
}

export interface IdentityCandidate {
  title: string
  alternativeTitles?: string[]
  year?: number | null
  type: MediaIdentityType
  ids: ExternalIds
}

export interface IdentityTarget {
  title: string
  alternativeTitles?: string[]
  year?: number | null
  type: MediaIdentityType
  ids: ExternalIds
}

export interface IdentityIssue {
  field: keyof ExternalIds
  value: string
  message: string
}

export interface IdentityMatch {
  decision: 'EXACT' | 'PROBABLE' | 'REJECT'
  score: number
  reasons: string[]
  matchedId: keyof ExternalIds | null
}

const ID_PATTERNS: Record<keyof ExternalIds, RegExp> = {
  tmdbId: /^\d{1,9}$/,
  imdbId: /^tt\d{7,8}$/,
  anilistId: /^\d{1,9}$/,
  malId: /^\d{1,9}$/,
  tvdbId: /^\d{1,9}$/,
}

export function normalizeTitle(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function stripLeadingArticle(title: string): string {
  return normalizeTitle(title).replace(/^(the|a|an)\s+/, '')
}

export function validateExternalIds(ids: ExternalIds): IdentityIssue[] {
  const issues: IdentityIssue[] = []
  for (const key of Object.keys(ID_PATTERNS) as (keyof ExternalIds)[]) {
    const value = ids[key]?.trim()
    if (!value) continue
    if (!ID_PATTERNS[key].test(value)) {
      issues.push({ field: key, value, message: `invalid ${key} format` })
    }
  }
  if (!ids.tmdbId && !ids.imdbId && !ids.anilistId && !ids.malId && !ids.tvdbId) {
    issues.push({ field: 'tmdbId', value: '', message: 'at least one external identifier is required' })
  }
  return issues
}

function titleVariants(candidate: IdentityCandidate | IdentityTarget): string[] {
  return [candidate.title, ...(candidate.alternativeTitles ?? [])]
    .map(stripLeadingArticle)
    .filter((value) => value.length > 0)
}

function tokenScore(left: string, right: string): number {
  const a = new Set(left.split(' ').filter(Boolean))
  const b = new Set(right.split(' ').filter(Boolean))
  if (!a.size || !b.size) return 0
  let shared = 0
  for (const token of a) if (b.has(token)) shared += 1
  return shared / Math.max(a.size, b.size)
}

export function matchIdentity(candidate: IdentityCandidate, target: IdentityTarget): IdentityMatch {
  const reasons: string[] = []
  const keys = Object.keys(ID_PATTERNS) as (keyof ExternalIds)[]

  for (const key of keys) {
    const left = candidate.ids[key]
    const right = target.ids[key]
    if (!left || !right) continue
    if (left !== right) {
      reasons.push(`${key} conflicts: ${left} vs ${right}`)
      return { decision: 'REJECT', score: 0, reasons, matchedId: null }
    }
    reasons.push(`${key} matches exactly`)
    return { decision: 'EXACT', score: 1, reasons, matchedId: key }
  }

  if (candidate.type !== target.type) {
    reasons.push(`media type differs: ${candidate.type} vs ${target.type}`)
    return { decision: 'REJECT', score: 0, reasons, matchedId: null }
  }

  const candidateVariants = titleVariants(candidate)
  const targetVariants = titleVariants(target)
  let bestTitleScore = 0
  for (const left of candidateVariants) {
    for (const right of targetVariants) {
      if (left === right) bestTitleScore = 1
      else bestTitleScore = Math.max(bestTitleScore, tokenScore(left, right))
    }
  }

  if (bestTitleScore === 0) {
    reasons.push('no compatible title')
    return { decision: 'REJECT', score: 0, reasons, matchedId: null }
  }

  if (candidate.year && target.year) {
    const difference = Math.abs(candidate.year - target.year)
    if (difference > 1) {
      reasons.push(`release years differ by ${difference}`)
      return { decision: 'REJECT', score: 0, reasons, matchedId: null }
    }
    if (difference > 0) reasons.push(`release years differ by ${difference}; allowed for regional releases`)
  } else {
    reasons.push('one release year is missing')
  }

  if (bestTitleScore === 1 && candidate.year && target.year && candidate.year === target.year) {
    reasons.push('normalized title and release year match')
    return { decision: 'EXACT', score: 0.92, reasons, matchedId: null }
  }

  if (bestTitleScore >= 0.8) {
    reasons.push(`title similarity ${bestTitleScore.toFixed(2)} with compatible type/year`)
    return { decision: 'PROBABLE', score: bestTitleScore, reasons, matchedId: null }
  }

  reasons.push(`title similarity ${bestTitleScore.toFixed(2)} is below the 0.80 threshold`)
  return { decision: 'REJECT', score: bestTitleScore, reasons, matchedId: null }
}
