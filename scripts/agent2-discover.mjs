/**
 * Agent 2 — resumable discovery batch.
 *
 * Reads the existing local TMDB snapshot, finds animation/film candidates that
 * are NOT already in the published CINEMAX catalogue, and writes a sharded,
 * machine-readable discovery set. Metadata is real (TMDB snapshot); no video
 * source, resolution, subtitle or playback permission is invented.
 *
 * Usage:
 *   node scripts/agent2-discover.mjs [--limit 30000]
 */
import { createReadStream } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'csv-parse'

const root = process.cwd()
const cache = path.join(root, '.data-cache', 'tmdb_full.csv')
const browsePath = path.join(root, 'public', 'data', 'browse', 'all.json')
const outDir = path.join(root, 'data-sources', 'agent2')
const shardDir = path.join(outDir, 'discovery')
const shardSize = 1000
const limitArg = process.argv.indexOf('--limit')
const limit = limitArg >= 0 ? Number(process.argv[limitArg + 1]) : 30000
const now = new Date().toISOString()

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function number(value, fallback = null) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function first(value) {
  return String(value ?? '').split(',').map((entry) => entry.trim()).filter(Boolean)[0] ?? null
}

function poster(pathValue, size = 'w500') {
  return pathValue ? `https://image.tmdb.org/t/p/${size}${pathValue}` : null
}

const existing = JSON.parse(await readFile(browsePath, 'utf8'))
const existingIds = new Set(existing.map((entry) => entry.id))
const existingTitleYears = new Set(existing.map((entry) => `${normalize(entry.title)}|${entry.year ?? ''}`))
const existingImdb = new Set() // filled from title packs when available

// Build an IMDb dedupe set from the published title packs. This is optional but
// prevents a second record for the same film when TMDB ids differ.
for (let pack = 0; pack < 512; pack += 1) {
  try {
    const file = path.join(root, 'public', 'data', 'titles', `pack-${String(pack).padStart(3, '0')}.json`)
    const items = JSON.parse(await readFile(file, 'utf8'))
    for (const item of items) if (item.imdbId) existingImdb.add(item.imdbId)
  } catch {
    /* a missing pack is not fatal; the main id/title dedupe still applies */
  }
}

const candidates = []
const seenKeys = new Set()
let scanned = 0
let animationRows = 0
let duplicateRows = 0

await new Promise((resolve, reject) => {
  createReadStream(cache)
    .pipe(
      parse({
        columns: true,
        skip_empty_lines: true,
        relax_quotes: true,
        relax_column_count: true,
        bom: true,
      }),
    )
    .on('data', (row) => {
      scanned += 1
      if (!(row.genres || '').includes('Animation')) return
      animationRows += 1
      if (row.adult === 'True' || row.status !== 'Released') return
      const id = String(row.id ?? '').trim()
      const title = String(row.title ?? '').trim()
      const year = Number(String(row.release_date ?? '').slice(0, 4))
      if (!id || !title || !Number.isInteger(year) || year < 1900 || year > 2026) return
      const key = `${normalize(title)}|${year}`
      const imdb = String(row.imdb_id ?? '').trim()
      if (
        existingIds.has(`m-${id}`) ||
        existingTitleYears.has(key) ||
        (imdb && existingImdb.has(imdb)) ||
        seenKeys.has(key)
      ) {
        duplicateRows += 1
        return
      }
      seenKeys.add(key)

      const genres = String(row.genres ?? '')
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)
      const runtime = number(row.runtime)
      const votes = number(row.vote_count, 0)
      const popularity = number(row.popularity, 0)
      const originalLanguage = String(row.original_language ?? '').trim() || null
      const country = first(row.production_countries)
      const posterUrl = poster(row.poster_path)
      const backdropUrl = poster(row.backdrop_path, 'w1280')
      const isAnime = originalLanguage === 'ja' || genres.some((genre) => /anime/i.test(genre))
      const categories = ['animation']
      if (isAnime) categories.push('anime')
      if (runtime !== null && runtime > 0 && runtime < 40) categories.push('short')
      if (year < 1970) categories.push('classic-cartoon')
      if (genres.includes('Documentary')) categories.push('documentary')
      if (genres.includes('Family')) categories.push('family')
      if (genres.includes('Science Fiction')) categories.push('science-fiction')
      if (genres.includes('Fantasy')) categories.push('fantasy')
      if (genres.includes('Adventure')) categories.push('adventure')

      candidates.push({
        title_id: `m-${id}`,
        canonical_title: title,
        original_title: String(row.original_title ?? '').trim() || null,
        release_year: year,
        media_type: 'movie',
        source_provider: 'TMDB snapshot (cinemax-movies-data)',
        source_asset_identifier: `tmdb:${id}`,
        source_media_url_or_internal_storage_key: null,
        license_name: 'TMDB API Terms of Use (metadata only; not a video licence)',
        license_url: 'https://www.themoviedb.org/documentation/api/terms-of-use',
        rights_evidence: 'Metadata record only. No video asset was identified or verified; no playback/redistribution right is asserted.',
        commercial_use_allowed: null,
        redistribution_allowed: null,
        internal_hosting_allowed: false,
        embedding_allowed: false,
        territory_restrictions: null,
        video_format: null,
        codec: null,
        measured_width: null,
        measured_height: null,
        duration_seconds: null,
        audio_tracks: [],
        subtitle_tracks: [],
        playback_test_status: 'NO_SOURCE_FOUND',
        last_verified_at: now,
        categories,
        metadata: {
          original_language: originalLanguage,
          runtime_minutes: runtime,
          genres,
          country,
          overview: String(row.overview ?? '').trim() || null,
          poster_url: posterUrl,
          backdrop_url: backdropUrl,
          image_provider: 'TMDB',
          image_permission: 'TMDB API Terms of Use — attribution required',
          vote_average: number(row.vote_average),
          vote_count: votes,
          popularity,
          imdb_id: imdb || null,
        },
      })
    })
    .on('end', resolve)
    .on('error', reject)
})

candidates.sort(
  (a, b) =>
    (b.metadata.vote_count ?? 0) - (a.metadata.vote_count ?? 0) ||
    (b.metadata.popularity ?? 0) - (a.metadata.popularity ?? 0) ||
    a.title_id.localeCompare(b.title_id),
)

const selected = candidates.slice(0, Math.max(0, limit))
await mkdir(shardDir, { recursive: true })

const shards = []
for (let start = 0; start < selected.length; start += shardSize) {
  const chunk = selected.slice(start, start + shardSize)
  const index = Math.floor(start / shardSize)
  const file = `shard-${String(index).padStart(3, '0')}.json`
  await writeFile(path.join(shardDir, file), JSON.stringify(chunk))
  shards.push({
    file,
    count: chunk.length,
    first_title_id: chunk[0]?.title_id ?? null,
    last_title_id: chunk[chunk.length - 1]?.title_id ?? null,
  })
}

const categoryCounts = {}
for (const record of selected) {
  for (const category of record.categories) categoryCounts[category] = (categoryCounts[category] ?? 0) + 1
}

const summary = {
  generatedAt: now,
  generator: 'scripts/agent2-discover.mjs',
  source: {
    file: '.data-cache/tmdb_full.csv',
    provider: 'TMDB snapshot via cinemax-movies-data',
    license: 'TMDB API Terms of Use',
    note: 'Discovery metadata only. No video asset or playback permission is inferred.',
  },
  scanned,
  animationRows,
  duplicateRows,
  candidatesBeforeLimit: candidates.length,
  selected: selected.length,
  limit,
  shardSize,
  shardCount: shards.length,
  categories: categoryCounts,
  playbackStatusCounts: { NO_SOURCE_FOUND: selected.length },
  existingCatalogue: existing.length,
  existingTitleYears: existingTitleYears.size,
  existingImdbIds: existingImdb.size,
  shards,
}

await writeFile(path.join(outDir, 'discovery-index.json'), `${JSON.stringify(summary, null, 2)}\n`)
await writeFile(path.join(outDir, 'discovery-checkpoint.json'), `${JSON.stringify({
  generatedAt: now,
  complete: selected.length >= limit,
  selected: selected.length,
  target: limit,
  next: selected.length >= limit ? null : 'rerun after widening filters or adding another metadata source',
  sourceFile: '.data-cache/tmdb_full.csv',
}, null, 2)}\n`)

console.log(`scanned ${scanned.toLocaleString()} · animation ${animationRows.toLocaleString()} · deduped ${duplicateRows.toLocaleString()}`)
console.log(`candidates ${candidates.length.toLocaleString()} · selected ${selected.length.toLocaleString()} · shards ${shards.length}`)
console.log(`index → ${path.relative(root, path.join(outDir, 'discovery-index.json'))}`)
