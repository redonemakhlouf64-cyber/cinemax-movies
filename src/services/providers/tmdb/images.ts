export const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/'
export const TMDB_IMAGE_SIZES = {
  poster: ['w92', 'w154', 'w185', 'w342', 'w500', 'w780', 'original'],
  backdrop: ['w300', 'w780', 'w1280', 'original'],
  profile: ['w45', 'w185', 'h632', 'original'],
  still: ['w92', 'w185', 'w300', 'original'],
  logo: ['w45', 'w92', 'w154', 'w185', 'w300', 'w500', 'original'],
} as const

export type TmdbImageKind = keyof typeof TMDB_IMAGE_SIZES

/**
 * Builds a public TMDB image URL. Image paths are public metadata; the API
 * credential is never part of an image URL. Unknown sizes are rejected rather
 * than silently constructing an arbitrary CDN path.
 */
export function tmdbImageUrl(
  path: string | null | undefined,
  kind: TmdbImageKind = 'poster',
  size?: string,
): string | undefined {
  if (!path) return undefined
  if (!path.startsWith('/')) return undefined
  const allowed = TMDB_IMAGE_SIZES[kind] as readonly string[]
  const chosen = size ?? (kind === 'poster' ? 'w500' : kind === 'backdrop' ? 'w1280' : kind === 'profile' ? 'w185' : 'w300')
  if (!allowed.includes(chosen)) return undefined
  return `${TMDB_IMAGE_BASE}${chosen}${path}`
}

export function tmdbPoster(path: string | null | undefined, size = 'w500'): string | undefined {
  return tmdbImageUrl(path, 'poster', size)
}

export function tmdbBackdrop(path: string | null | undefined, size = 'w1280'): string | undefined {
  return tmdbImageUrl(path, 'backdrop', size)
}

export function tmdbProfile(path: string | null | undefined, size = 'w185'): string | undefined {
  return tmdbImageUrl(path, 'profile', size)
}
