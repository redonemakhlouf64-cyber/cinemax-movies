/**
 * Ratings adapter.
 *
 * The static GitHub Pages release has no authenticated backend, so the only
 * genuine rating source is the current device. This adapter persists private
 * ratings in localStorage and never fabricates aggregate community data.
 *
 * A server implementation can satisfy the same interface later. The comments
 * document the expected contract rather than pretending a backend exists.
 */
export interface LocalRating {
  titleId: string
  score: number
  review?: string
  updatedAt: string
}

const STORAGE_KEY = 'cinemax-ratings-v1'

function readAll(): Record<string, LocalRating> {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function getRating(titleId: string): LocalRating | null {
  return readAll()[titleId] ?? null
}

export function saveRating(titleId: string, score: number, review?: string): LocalRating {
  const all = readAll()
  const rating: LocalRating = {
    titleId,
    score: Math.min(10, Math.max(1, Math.round(score))),
    review: review?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  }
  all[titleId] = rating
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    /* storage can be unavailable */
  }
  return rating
}

export function removeRating(titleId: string): void {
  const all = readAll()
  delete all[titleId]
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    /* ignore */
  }
}

export function localDistribution(): number[] {
  const all = Object.values(readAll())
  const buckets = Array.from({ length: 10 }, () => 0)
  for (const rating of all) buckets[rating.score - 1] += 1
  return buckets
}
