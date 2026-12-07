import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createTmdbClient } from './lib/tmdb.mjs'

const root = process.cwd()
const packDir = path.join(root, 'public', 'data', 'titles')
const providerDir = path.join(root, 'public', 'data', 'providers')
const outputPath = path.join(providerDir, 'tmdb-ids.json')
const seedPath = path.join(root, 'config', 'tmdb-id-seeds.json')
const cachePath = path.join(root, '.data-cache', 'tmdb-id-cache.json')
const reportPath = path.join(root, 'reports', 'TMDB_ID_RESOLUTION.md')

const args = new Set(process.argv.slice(2))
const limitArg = process.argv.find((arg) => arg.startsWith('--limit='))
const idsArg = process.argv.find((arg) => arg.startsWith('--ids='))
const onlyIds = idsArg
  ? new Set(idsArg.slice('--ids='.length).split(',').map((value) => value.trim()).filter(Boolean))
  : null
const limit = args.has('--all') ? Infinity : limitArg ? Math.max(1, Number(limitArg.split('=')[1]) || 100) : 100
const refresh = args.has('--refresh')
const token = (process.env.TMDB_API_READ_ACCESS_TOKEN ?? '').trim()
const apiKey = (process.env.TMDB_API_KEY ?? '').trim()

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim()
}

function yearOf(value) {
  const year = Number(String(value ?? '').slice(0, 4))
  return Number.isFinite(year) && year > 1800 ? year : undefined
}

function titleMatches(expected, ...candidates) {
  const target = normalize(expected)
  if (!target) return false
  return candidates.some((candidate) => {
    const value = normalize(candidate)
    return Boolean(value) && value === target
  })
}

function yearMatches(expected, candidate) {
  if (!expected || !candidate) return false
  return Math.abs(expected - candidate) <= 1
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return fallback
  }
}

const seeds = await readJson(seedPath, {})
const existingFile = await readJson(outputPath, { titles: {} })
const existing = existingFile.titles && typeof existingFile.titles === 'object' ? existingFile.titles : {}
const cache = await readJson(cachePath, {})
const titles = {}

for (const file of (await readdir(packDir)).filter((name) => /^pack-\d+\.json$/.test(name)).sort()) {
  const records = JSON.parse(await readFile(path.join(packDir, file), 'utf8'))
  for (const record of records) titles[record.id] = record
}

const candidates = Object.values(titles)
  .filter((title) => !onlyIds || onlyIds.has(title.id))
  .filter((title) => (refresh ? true : !existing[title.id]) && !seeds[title.id])
  .filter((title) => (title.type === 'movie' ? title.sourceId || title.imdbId : title.imdbId || title.title))
  .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))

const map = { ...seeds, ...existing }
const stats = { scanned: candidates.length, resolved: 0, cached: 0, skipped: 0, failed: 0, ambiguous: 0 }
const unresolved = []

if (!token && !apiKey) {
  console.log('TMDB id resolution skipped: TMDB_API_READ_ACCESS_TOKEN / TMDB_API_KEY is not configured.')
  await mkdir(providerDir, { recursive: true })
  await writeFile(
    outputPath,
    `${JSON.stringify(
      {
        version: 1,
        generatedAt: new Date().toISOString(),
        method: 'Existing mappings and documented seeds only; no TMDB credential was available for this run.',
        titles: map,
      },
      null,
      2,
    )}\n`,
  )
  await mkdir(path.join(root, 'reports'), { recursive: true })
  await writeFile(
    reportPath,
    `# TMDB id resolution\n\nGenerated: ${new Date().toISOString()}\n\n**Status: not run.** No \`TMDB_API_READ_ACCESS_TOKEN\` or \`TMDB_API_KEY\` was present. The published map contains only the documented seed matches and any mappings that were already committed.\n\n## Seed evidence\n\n${Object.entries(map)
      .map(([titleId, record]) => `- \`${titleId}\` → TMDB ${record.mediaType} ${record.tmdbId}: ${record.evidence ?? 'no evidence recorded'}`)
      .join('\n') || '- None.'}\n\n## Security\n\nNo credential is written to this report, the public JSON, or the browser bundle.\n`,
  )
  process.exit(0)
}

const client = createTmdbClient({
  readAccessToken: token || undefined,
  apiKey: apiKey || undefined,
  minIntervalMs: 130,
})

let processed = 0
for (const title of candidates) {
  if (processed >= limit) break
  processed += 1
  const isMovie = title.type === 'movie'
  const expectedType = isMovie ? 'movie' : 'tv'
  const numericSourceId = isMovie && Number.isSafeInteger(Number(title.sourceId)) && Number(title.sourceId) > 0
    ? Number(title.sourceId)
    : null
  const cacheKey = isMovie
    ? `movie:${numericSourceId ? `tmdb:${numericSourceId}` : title.imdbId ? `imdb:${title.imdbId}` : `title:${normalize(title.title)}|${title.year ?? ''}`}`
    : title.imdbId ? `imdb:${title.imdbId}` : `title:${normalize(title.title)}|${title.year ?? ''}`
  const cached = refresh ? null : cache[cacheKey]
  if (cached && cached.tmdbId) {
    if (cached.mediaType === expectedType && cached.titleMatches) {
      map[title.id] = {
        tmdbId: cached.tmdbId,
        mediaType: cached.mediaType,
        evidence: `TMDB ${cached.mediaType === 'tv' ? 'TV' : 'movie'} match cached from ${cached.source ?? 'previous run'}.`,
      }
      stats.cached += 1
    }
    continue
  }

  try {
    let match = null
    let source = ''
    let directLookupError = ''

    if (isMovie) {
      if (numericSourceId) {
        try {
          const details = await client.request(`/movie/${numericSourceId}`)
          if (
            titleMatches(title.title, details.title, details.original_title) &&
            yearMatches(title.year, yearOf(details.release_date))
          ) {
            match = details
            source = `Existing TMDB sourceId /movie/${numericSourceId} verified with exact title/year`
          }
        } catch (error) {
          directLookupError = error instanceof Error ? error.message : String(error)
        }
      }
      if (!match && title.imdbId && /^tt\d+$/.test(title.imdbId)) {
        const found = await client.find(title.imdbId, 'imdb_id')
        const result = (found?.movie_results ?? []).find((entry) =>
          titleMatches(title.title, entry.title, entry.original_title) && yearMatches(title.year, yearOf(entry.release_date)),
        )
        if (result) {
          match = result
          source = `IMDb ${title.imdbId} → TMDB movie ${result.id} (title/year match)`
        } else if ((found?.movie_results ?? []).length) {
          stats.ambiguous += 1
          unresolved.push({ id: title.id, title: title.title, year: title.year, reason: 'IMDb matched movie result but title/year did not match strictly' })
        }
      }
      if (!match && title.title && title.year) {
        const searched = await client.searchMovie(title.title, title.year)
        const exact = (searched?.results ?? []).filter((entry) =>
          titleMatches(title.title, entry.title, entry.original_title) && yearMatches(title.year, yearOf(entry.release_date)),
        )
        if (exact.length === 1) {
          match = exact[0]
          source = `TMDB movie search exact title/year match ${exact[0].id}`
        } else if (exact.length > 1) {
          stats.ambiguous += 1
          unresolved.push({ id: title.id, title: title.title, year: title.year, reason: `TMDB movie search returned ${exact.length} strict matches` })
        }
      }
    } else if (title.imdbId && /^tt\d+$/.test(title.imdbId)) {
      const found = await client.find(title.imdbId, 'imdb_id')
      const result = (found?.tv_results ?? []).find((entry) =>
        titleMatches(title.title, entry.name, entry.original_name) && yearMatches(title.year, yearOf(entry.first_air_date)),
      )
      if (result) {
        match = result
        source = `IMDb ${title.imdbId} → TMDB TV ${result.id} (title/year match)`
      } else if ((found?.tv_results ?? []).length) {
        stats.ambiguous += 1
        unresolved.push({ id: title.id, title: title.title, year: title.year, reason: 'IMDb matched TV result but title/year did not match strictly' })
      }
    }
    if (!match && !isMovie && title.title && title.year) {
      const searched = await client.searchTv(title.title, title.year)
      const result = (searched?.results ?? []).find((entry) =>
        titleMatches(title.title, entry.name, entry.original_name) && yearMatches(title.year, yearOf(entry.first_air_date)),
      )
      if (result) {
        match = result
        source = `TMDB TV search exact title/year match ${result.id}`
      }
    }
    if (!match) {
      stats.skipped += 1
      cache[cacheKey] = { tmdbId: null, titleMatches: false, checkedAt: new Date().toISOString() }
      const reason = directLookupError
        ? `Direct TMDB sourceId lookup failed (${directLookupError}) and no strict fallback match was found`
        : `No strict TMDB ${isMovie ? 'movie' : 'TV'} match`
      unresolved.push({ id: title.id, title: title.title, year: title.year, reason })
      continue
    }
    map[title.id] = {
      tmdbId: match.id,
      mediaType: expectedType,
      evidence: `${source}; catalogue title "${title.title}" (${title.year ?? 'year unknown'}), IMDb ${title.imdbId ?? 'not recorded'}.`,
    }
    cache[cacheKey] = {
      tmdbId: match.id,
      mediaType: expectedType,
      titleMatches: true,
      source,
      checkedAt: new Date().toISOString(),
    }
    stats.resolved += 1
    console.log(`✓ ${title.id} ${title.title} → TMDB ${expectedType === 'movie' ? 'MOVIE' : 'TV'} ${match.id}`)
  } catch (error) {
    stats.failed += 1
    unresolved.push({ id: title.id, title: title.title, year: title.year, reason: error instanceof Error ? error.message : String(error) })
    console.log(`✗ ${title.id} ${title.title}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

await mkdir(providerDir, { recursive: true })
await mkdir(path.dirname(cachePath), { recursive: true })
await writeFile(
  outputPath,
  `${JSON.stringify(
    {
      version: 1,
      generatedAt: new Date().toISOString(),
      method: 'Seeded documented examples plus server-side verification of existing movie TMDB source ids and TMDB /find (IMDb) / strict search for TV/anime. No title-name guesswork in the browser.',
      titles: map,
    },
    null,
    2,
  )}\n`,
)
await writeFile(cachePath, JSON.stringify(cache, null, 2))

const report = `# TMDB id resolution\n\nGenerated: ${new Date().toISOString()}\n\n- Candidate movie/TV/anime records scanned this run: ${processed}\n- Newly resolved: ${stats.resolved}\n- Reused from cache: ${stats.cached}\n- Strictly unmatched: ${stats.skipped}\n- Ambiguous: ${stats.ambiguous}\n- Failed requests: ${stats.failed}\n- Total mapped titles now published: ${Object.keys(map).length}\n\n## Method\n\nMovies whose provenance is the TMDB snapshot already store their TMDB id in \`sourceId\`; this job verifies each sampled movie through \`/movie/{id}\` (and only falls back to IMDb \`/find\` or an exact search when needed). TV and anime records from TVmaze/AniList do not store a TMDB id, so this job resolves them through the official TMDB \`/find\` endpoint using the recorded IMDb id and then the TV search endpoint. A result is accepted only when the normalized title and release year match within the existing one-year release-date tolerance. No unresolved title is guessed.\n\n## Unresolved samples\n\n${unresolved.slice(0, 40).map((entry) => `- \`${entry.id}\` — ${entry.title} (${entry.year ?? '—'}): ${entry.reason}`).join('\n') || '- None in this run.'}\n\n## Security\n\nNo credential is written to this report, the public JSON, or the browser bundle. The job uses \`TMDB_API_READ_ACCESS_TOKEN\` or \`TMDB_API_KEY\` from the workflow secret.\n`
await mkdir(path.join(root, 'reports'), { recursive: true })
await writeFile(reportPath, report)
console.log(`\nTMDB mappings: ${Object.keys(map).length} total · ${stats.resolved} new · ${stats.cached} cached`)
