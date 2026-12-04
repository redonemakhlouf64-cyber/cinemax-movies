import { createHash } from 'node:crypto'

export function stripHtml(value = '') {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

export function cleanOverview(value, max = 1400) {
  const text = stripHtml(value ?? '')
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

export function normalizeTitle(value = '') {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'":!?.,&–—-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseGenres(value) {
  if (!value) return []
  let list = []
  if (Array.isArray(value)) {
    list = value.map((g) => (typeof g === 'string' ? g : g?.name)).filter(Boolean)
  } else {
    const text = String(value).trim()
    if (text.startsWith('[')) {
      try {
        const parsed = JSON.parse(text.replace(/'/g, '"'))
        list = parsed.map((g) => (typeof g === 'string' ? g : g?.name)).filter(Boolean)
      } catch {
        list = []
      }
    }
    if (!list.length) list = text.split(/[,|]/)
  }
  const allowed = new Set([
    'Action', 'Adventure', 'Animation', 'Anime', 'Biography', 'Comedy', 'Crime', 'Documentary',
    'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Music', 'Musical', 'Mystery', 'Romance',
    'Sci-Fi', 'Science Fiction', 'Thriller', 'War', 'Western', 'TV Movie', 'Short', 'Sport',
    'Supernatural', 'Slice of Life', 'Mecha', 'Psychological', 'Martial Arts', 'Isekai',
  ])
  const cleaned = list
    .map((g) => String(g).trim())
    .filter(Boolean)
    .map((g) => (g === 'Sci-Fi' ? 'Science Fiction' : g))
    .filter((g) => allowed.has(g))
  return [...new Set(cleaned)]
}

export function yearFromDate(value) {
  const y = Number(String(value ?? '').slice(0, 4))
  return Number.isFinite(y) && y >= 1870 && y <= 2100 ? y : undefined
}

export function tmdbPoster(path, size = 'w500') {
  if (!path) return undefined
  if (/^https?:\/\//.test(path)) return path
  return `https://image.tmdb.org/t/p/${size}${path.startsWith('/') ? path : `/${path}`}`
}

export function hashObject(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16)
}

export function pick(obj, keys) {
  const out = {}
  for (const key of keys) if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') out[key] = obj[key]
  return out
}

export function summaryOf(record) {
  return {
    ...pick(record, ['id', 'type', 'title', 'year', 'rating', 'votes', 'genres', 'language', 'poster', 'runtime', 'seasons', 'episodes', 'safety', 'animeFormat']),
    country: record.country ?? record.countries?.[0],
  }
}

export function scorePopularity(record) {
  return (record.popularity ?? 0) * 0.7 + Math.log10((record.votes ?? 0) + 10) * 6 + (record.rating ?? 0) * 2
}

export function sortByPopularity(list) {
  return [...list].sort((a, b) => scorePopularity(b) - scorePopularity(a))
}

export function uniqueBy(list, keyFn) {
  const seen = new Set()
  return list.filter((item) => {
    const key = keyFn(item)
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function chunk(list, size) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

export function hashId(id) {
  let hash = 0x811c9dc5
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash % 512
}

export function languageName(code, locale = 'en') {
  if (!code) return undefined
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(code)
  } catch {
    return code
  }
}

export function logStep(message) {
  console.log(`\n▸ ${message}`)
}
