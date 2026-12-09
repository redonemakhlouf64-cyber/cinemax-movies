import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  createTmdbClient,
  normalizeWatchProviders,
  pickOfficialTrailer,
} from './lib/tmdb.mjs'

const root = process.cwd()
const packDir = path.join(root, 'public', 'data', 'titles')
const providerDir = path.join(root, 'public', 'data', 'providers')
const idMapPath = path.join(providerDir, 'tmdb-ids.json')
const outputPath = path.join(providerDir, 'tmdb-enrichment.json')
const reportPath = path.join(root, 'reports', 'TMDB_ENRICHMENT.md')

const args = new Set(process.argv.slice(2))
const limitArg = process.argv.find((arg) => arg.startsWith('--limit='))
const limit = args.has('--all') ? Infinity : limitArg ? Math.max(1, Number(limitArg.split('=')[1]) || 250) : 250
const token = (process.env.TMDB_API_READ_ACCESS_TOKEN ?? '').trim()
const apiKey = (process.env.TMDB_API_KEY ?? '').trim()
const regions = (process.env.TMDB_WATCH_REGIONS ?? 'US,GB,EG,SA,AE')
  .split(',')
  .map((region) => region.trim().toUpperCase())
  .filter((region) => /^[A-Z]{2}$/.test(region))

const attribution = {
  tmdb: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
  justwatch: 'Streaming availability data is powered by JustWatch and supplied through TMDB.',
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return fallback
  }
}

async function loadTitles() {
  const titles = new Map()
  for (const file of (await readdir(packDir)).filter((name) => /^pack-\d+\.json$/.test(name)).sort()) {
    const records = JSON.parse(await readFile(path.join(packDir, file), 'utf8'))
    for (const record of records) titles.set(record.id, record)
  }
  return titles
}

function emptyDocument(method) {
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    method,
    regions,
    attribution,
    titles: {},
  }
}

function writeReport({ status, processed, trailers, availability, failed, method, unresolved }) {
  const body = `# TMDB enrichment

Generated: ${new Date().toISOString()}

**Status: ${status}**

- Mapped titles considered: ${processed}
- Records with an official YouTube trailer: ${trailers}
- Records with regional watch-provider data: ${availability}
- Failed requests: ${failed}
- Regions requested: ${regions.join(', ')}
- Method: ${method}

## Rights and attribution

${attribution.tmdb}

${attribution.justwatch}

TMDB watch-provider responses are not full deep links. CINEMAX only publishes the TMDB watch-page link returned by the API, never a constructed provider URL. Provider names and logos are shown as availability signals, not as proof of a licence, stream quality, language, or territory entitlement.

## Unresolved samples

${unresolved.slice(0, 40).map((entry) => `- \`${entry.id}\` — ${entry.title ?? 'unknown'}: ${entry.reason}`).join('\n') || '- None in this run.'}

## Security

No TMDB credential is written to this report, the public JSON, or the browser bundle. The job reads \`TMDB_API_READ_ACCESS_TOKEN\` or \`TMDB_API_KEY\` from the process environment and sends it only to \`api.themoviedb.org\`.
`
  return body
}

if (!token && !apiKey) {
  const existing = await readJson(outputPath, null)
  if (!existing) {
    await mkdir(providerDir, { recursive: true })
    await writeFile(
      outputPath,
      `${JSON.stringify(
        emptyDocument('Not run: no TMDB credential was available. This file only describes the supported shape and contains no invented availability.'),
        null,
        2,
      )}\n`,
    )
  }
  await mkdir(path.dirname(reportPath), { recursive: true })
  await writeFile(
    reportPath,
    writeReport({
      status: 'not run',
      processed: 0,
      trailers: 0,
      availability: 0,
      failed: 0,
      method: 'No TMDB credential was present. Existing published enrichment was preserved.',
      unresolved: [],
    }),
  )
  console.log('TMDB enrichment skipped: TMDB_API_READ_ACCESS_TOKEN / TMDB_API_KEY is not configured.')
  process.exit(0)
}

const idMap = await readJson(idMapPath, { titles: {} })
const titleRecords = await loadTitles()

// TV/anime ids come from the published resolver map. Movies already carry
// their TMDB id in sourceId from the licensed movie snapshot. The job never
// searches by title at enrichment time; it only enriches verified ids.
const mappingById = new Map()
for (const [titleId, record] of Object.entries(idMap.titles ?? {})) {
  if (record && Number.isSafeInteger(record.tmdbId) && record.tmdbId > 0 && (record.mediaType === 'movie' || record.mediaType === 'tv')) {
    mappingById.set(titleId, { tmdbId: record.tmdbId, mediaType: record.mediaType })
  }
}
const movieCandidates = [...titleRecords.values()]
  .filter((title) => title.type === 'movie')
  .map((title) => ({ title, tmdbId: Number(title.sourceId) }))
  .filter((entry) => Number.isSafeInteger(entry.tmdbId) && entry.tmdbId > 0)
  .sort((a, b) => (b.title.popularity ?? 0) - (a.title.popularity ?? 0))
for (const { title, tmdbId } of movieCandidates) {
  if (!mappingById.has(title.id)) mappingById.set(title.id, { tmdbId, mediaType: 'movie' })
}
const mappings = [...mappingById.entries()].slice(0, limit)
const client = createTmdbClient({
  readAccessToken: token || undefined,
  apiKey: apiKey || undefined,
  minIntervalMs: 130,
})

const outputTitles = {}
const unresolved = []
const stats = { processed: mappings.length, trailers: 0, availability: 0, failed: 0 }

for (const [titleId, record] of mappings) {
  const local = titleRecords.get(titleId)
  try {
    const mediaType = record.mediaType
    const [videos, providers] = await Promise.all([
      client.videos(mediaType, record.tmdbId),
      client.watchProviders(mediaType, record.tmdbId),
    ])
    const trailer = pickOfficialTrailer(videos?.results, 'en')
    const watch = normalizeWatchProviders(providers, regions)
    if (!trailer && !Object.keys(watch).length) {
      unresolved.push({ id: titleId, title: local?.title, reason: 'TMDB returned no official YouTube trailer or provider availability for the requested regions.' })
      continue
    }
    outputTitles[titleId] = {
      tmdbId: record.tmdbId,
      mediaType,
      ...(trailer ? { trailer } : {}),
      ...(Object.keys(watch).length ? { watch } : {}),
      updatedAt: new Date().toISOString(),
    }
    if (trailer) stats.trailers += 1
    if (Object.keys(watch).length) stats.availability += 1
    console.log(`✓ ${titleId}${trailer ? ' trailer' : ''}${Object.keys(watch).length ? ` availability (${Object.keys(watch).join(',')})` : ''}`)
  } catch (error) {
    stats.failed += 1
    unresolved.push({ id: titleId, title: local?.title, reason: error instanceof Error ? error.message : String(error) })
    console.log(`✗ ${titleId} ${local?.title ?? ''}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

const method = 'Server-side TMDB /videos (official YouTube trailers only) and /watch/providers (JustWatch-backed regional availability). Movies use the verified TMDB sourceId from the catalogue; TV/anime use the published id-resolution map. No provider deep links are constructed.'
await mkdir(providerDir, { recursive: true })
await writeFile(
  outputPath,
  `${JSON.stringify(
    {
      version: 1,
      generatedAt: new Date().toISOString(),
      method,
      regions,
      attribution,
      titles: outputTitles,
    },
    null,
    2,
  )}\n`,
)
await mkdir(path.dirname(reportPath), { recursive: true })
await writeFile(
  reportPath,
  writeReport({
    status: 'completed',
    processed: stats.processed,
    trailers: stats.trailers,
    availability: stats.availability,
    failed: stats.failed,
    method,
    unresolved,
  }),
)

console.log(`\nTMDB enrichment: ${Object.keys(outputTitles).length} records · ${stats.trailers} trailers · ${stats.availability} availability · ${stats.failed} failed`)
