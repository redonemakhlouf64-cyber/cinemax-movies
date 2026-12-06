import type {
  BrowseEntry,
  HomeData,
  Manifest,
  MediaTitle,
  MediaType,
  Person,
  PersonIndexEntry,
  SearchEntry,
  EpisodeData,
} from '../types'

const DATA_ROOT = `${import.meta.env.BASE_URL}data/`
const cache = new Map<string, Promise<unknown>>()

export const PACK_COUNT = 512

export function packForId(id: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash % PACK_COUNT
}

function fetchJson<T>(path: string): Promise<T> {
  const url = `${DATA_ROOT}${path}`
  if (!cache.has(url)) {
    const request = fetch(url, { headers: { Accept: 'application/json' } }).then(async (res) => {
      if (!res.ok) throw new Error(`Failed to load ${path} (${res.status})`)
      return (await res.json()) as T
    })
    request.catch(() => cache.delete(url))
    cache.set(url, request)
  }
  return cache.get(url) as Promise<T>
}

export function getManifest() {
  return fetchJson<Manifest>('manifest.json')
}

export function getHome() {
  return fetchJson<HomeData>('home.json')
}

export function getBrowseIndex(type: MediaType | 'all' | 'watchable') {
  return fetchJson<BrowseEntry[]>(`browse/${type}.json`)
}

export interface ShardManifest {
  generatedAt: string
  total: number
  shards: { key: string; count: number }[]
}

export function getSearchManifest() {
  return fetchJson<ShardManifest>('search/index.json')
}

export function getSearchShard(key: string) {
  return fetchJson<SearchEntry[]>(`search/${key}.json`)
}

export function getPeopleSearchManifest() {
  return fetchJson<ShardManifest>('people/search/index.json')
}

export function getPeopleSearchShard(key: string) {
  return fetchJson<PersonIndexEntry[]>(`people/search/${key}.json`)
}

export function shardKeys(query: string): string[] {
  const words = normalize(query).split(' ').filter(Boolean)
  return [...new Set(words.map((word) => (/^[a-z0-9]/.test(word) ? word[0] : 'other')))]
}

export function getPeopleIndex() {
  return fetchJson<PersonIndexEntry[]>('people/index.json')
}

export async function getTitle(id: string): Promise<MediaTitle | null> {
  const pack = packForId(id)
  const items = await fetchJson<MediaTitle[]>(`titles/pack-${String(pack).padStart(3, '0')}.json`)
  return items.find((item) => item.id === id) ?? null
}

export function getEpisodes(titleId: string): Promise<EpisodeData | null> {
  return fetchJson<EpisodeData>(`episodes/${titleId}.json`).catch(() => null)
}

export async function getPerson(id: string): Promise<Person | null> {
  const pack = packForId(id)
  const items = await fetchJson<Person[]>(`people/pack-${String(pack).padStart(3, '0')}.json`)
  return items.find((item) => item.id === id) ?? null
}

export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim()
}

export function scoreTitle(entry: SearchEntry, query: string): number {
  const q = normalize(query)
  if (!q) return 0
  const title = normalize(entry.t)
  const original = entry.o ? normalize(entry.o) : ''
  const year = entry.y ? String(entry.y) : ''
  if (year === q) return 100
  if (title === q || original === q) return 95
  if (title.startsWith(q) || original.startsWith(q)) return 85
  if (title.split(' ').some((word) => word.startsWith(q))) return 70
  if (title.includes(q) || original.includes(q)) return 55
  if (year.startsWith(q)) return 40
  return 0
}

export function searchTitles(index: SearchEntry[], query: string, limit = 8): SearchEntry[] {
  const q = normalize(query)
  if (!q) return []
  const scored: { entry: SearchEntry; score: number }[] = []
  for (const entry of index) {
    const score = scoreTitle(entry, query)
    if (score > 0) scored.push({ entry, score })
  }
  scored.sort((a, b) => b.score - a.score || (b.entry.v ?? 0) - (a.entry.v ?? 0))
  return scored.slice(0, limit).map((s) => s.entry)
}

export function searchPeople(entries: PersonIndexEntry[], query: string, limit = 12): PersonIndexEntry[] {
  const q = normalize(query)
  if (!q) return []
  return entries
    .map((entry) => {
      const name = normalize(entry.name)
      let score = 0
      if (name === q) score = 100
      else if (name.startsWith(q)) score = 85
      else if (name.split(' ').some((word) => word.startsWith(q))) score = 70
      else if (name.includes(q)) score = 50
      return { entry, score }
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || (b.entry.pop ?? 0) - (a.entry.pop ?? 0))
    .slice(0, limit)
    .map((item) => item.entry)
}
