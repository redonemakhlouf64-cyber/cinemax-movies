#!/usr/bin/env node
// Resolves filmmap-dataset Wikidata QIDs to IMDb IDs via the Wikidata API.
//
// The CC0 dataset carries `qid` but no IMDb identifier, while CINEMAX keys
// titles on `imdbId`, so this bridge is required before any join is possible.
// Results are cached in .data-cache (gitignored) and the run is resumable.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const cacheDir = path.join(root, '.data-cache', 'filmmap')
const csvPath = path.join(cacheDir, 'productions.csv')
const outPath = path.join(cacheDir, 'qid-imdb.json')
const UA = 'CINEMAX-data-import/1.0 (github.com/redonemakhlouf64-cyber/cinemax-movies)'
const BATCH = 50 // wbgetentities accepts up to 50 ids per request
const KINDS = new Set(['film', 'tv', 'anime']) // games and manga are out of catalogue scope
const DELAY_MS = 750

function parseCsv(text) {
  const rows = []
  let field = ''
  let row = []
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1 } else quoted = false
      } else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else if (ch !== '\r') field += ch
  }
  if (field.length || row.length) { row.push(field); rows.push(row) }
  return rows
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function fetchBatch(ids) {
  const url = new URL('https://www.wikidata.org/w/api.php')
  url.searchParams.set('action', 'wbgetentities')
  url.searchParams.set('ids', ids.join('|'))
  url.searchParams.set('props', 'claims')
  url.searchParams.set('format', 'json')
  let lastError
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
      if (response.status === 429) {
        const wait = 2000 * (attempt + 1)
        await sleep(wait)
        lastError = new Error('429 rate limited')
        continue
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.json()
    } catch (error) {
      lastError = error
      await sleep(1000 * (attempt + 1))
    }
  }
  throw lastError ?? new Error('fetch failed')
}

const raw = await readFile(csvPath, 'utf8')
const table = parseCsv(raw)
const header = table[0]
const col = Object.fromEntries(header.map((name, index) => [name, index]))
const targets = []
for (const row of table.slice(1)) {
  const qid = (row[col.qid] ?? '').trim()
  const kind = (row[col.kind] ?? '').trim()
  if (!/^Q\d+$/.test(qid) || !KINDS.has(kind)) continue
  targets.push({ qid, kind, name: row[col.name] ?? '', year: row[col.year] ?? '' })
}

let cache = {}
try { cache = JSON.parse(await readFile(outPath, 'utf8')) } catch { cache = {} }
cache.results ??= {}
// Drop any entries a previous run recorded as failed so they are retried.
const poisoned = Object.entries(cache.results).filter(([, value]) => value?.error)
for (const [key] of poisoned) delete cache.results[key]
if (poisoned.length) console.log(`cleared ${poisoned.length} previously failed entries for retry`)
const pending = targets.filter((entry) => !(entry.qid in cache.results))
console.log(`filmmap targets (film/tv/anime): ${targets.length}`)
console.log(`already resolved: ${targets.length - pending.length}`)
console.log(`to fetch: ${pending.length} (${Math.ceil(pending.length / BATCH)} requests)`)

await mkdir(cacheDir, { recursive: true })
let fetched = 0
for (let i = 0; i < pending.length; i += BATCH) {
  const slice = pending.slice(i, i + BATCH)
  try {
    const data = await fetchBatch(slice.map((entry) => entry.qid))
    const entities = data?.entities ?? {}
    for (const entry of slice) {
      const entity = entities[entry.qid]
      const imdbIds = []
      if (entity?.claims) {
        for (const claim of entity.claims.P345 ?? []) {
          const value = claim?.mainsnak?.datavalue?.value
          if (typeof value === 'string' && /^tt\d+$/.test(value)) imdbIds.push(value)
        }
      }
      cache.results[entry.qid] = { imdbIds, kind: entry.kind, name: entry.name, year: entry.year }
    }
  } catch (error) {
    // Deliberately do NOT record these QIDs: writing them as "resolved with no
    // IMDb id" would make a resumed run skip them forever and silently corrupt
    // the join. Leaving them out means the next run retries them.
    console.error(`batch ${i / BATCH} failed, will retry on next run: ${error.message}`)
  }
  fetched += slice.length
  if (fetched % 2500 < BATCH || i + BATCH >= pending.length) {
    const resolved = Object.values(cache.results).filter((r) => r.imdbIds.length > 0).length
    console.log(`  ${fetched}/${pending.length} fetched · ${resolved} with IMDb id`)
    await writeFile(outPath, JSON.stringify(cache))
  }
  await sleep(DELAY_MS)
}

cache.retrievedAt = new Date().toISOString()
cache.source = 'https://github.com/Flightmussy/filmmap-dataset (CC0-1.0)'
cache.api = 'https://www.wikidata.org/w/api.php (P345)'
await writeFile(outPath, JSON.stringify(cache, null, 1))

const values = Object.values(cache.results)
const withImdb = values.filter((entry) => entry.imdbIds.length > 0)
const multi = values.filter((entry) => entry.imdbIds.length > 1)
console.log(`\nDone. QIDs processed: ${values.length}`)
console.log(`  with >=1 IMDb id: ${withImdb.length}`)
console.log(`  without IMDb id:  ${values.length - withImdb.length}`)
console.log(`  with >1 IMDb id:  ${multi.length} (ambiguous, needs manual review)`)
console.log(`Written: ${outPath}`)
