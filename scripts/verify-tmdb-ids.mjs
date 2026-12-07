import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createTmdbClient } from './lib/tmdb.mjs'

const root = process.cwd()
const packDir = path.join(root, 'public', 'data', 'titles')
const mapPath = path.join(root, 'public', 'data', 'providers', 'tmdb-ids.json')
const reportsDir = path.join(root, 'reports')
const jsonPath = path.join(reportsDir, 'tmdb-id-verification.json')
const reportPath = path.join(reportsDir, 'TMDB_ID_VERIFICATION.md')

const idsArg = process.argv.find((arg) => arg.startsWith('--ids='))
const onlyIds = idsArg
  ? new Set(idsArg.slice('--ids='.length).split(',').map((value) => value.trim()).filter(Boolean))
  : null
const limitArg = process.argv.find((arg) => arg.startsWith('--limit='))
const limit = process.argv.includes('--all')
  ? Infinity
  : limitArg
    ? Math.max(1, Number(limitArg.split('=')[1]) || 50)
    : 50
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

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return fallback
  }
}

const mapFile = await readJson(mapPath, { titles: {} })
const map = mapFile.titles && typeof mapFile.titles === 'object' ? mapFile.titles : {}
const titles = {}
for (const file of (await readdir(packDir)).filter((name) => /^pack-\d+\.json$/.test(name)).sort()) {
  const records = JSON.parse(await readFile(path.join(packDir, file), 'utf8'))
  for (const record of records) titles[record.id] = record
}

const generatedAt = new Date().toISOString()
await mkdir(reportsDir, { recursive: true })

if (!token && !apiKey) {
  const payload = {
    version: 1,
    generatedAt,
    configured: false,
    checked: 0,
    verified: 0,
    mismatched: 0,
    records: [],
    note: 'TMDB_API_READ_ACCESS_TOKEN / TMDB_API_KEY was not present. No live verification claim is made.',
  }
  await writeFile(jsonPath, `${JSON.stringify(payload, null, 2)}\n`)
  await writeFile(
    reportPath,
    `# TMDB id verification\n\nGenerated: ${generatedAt}\n\n**Status: not run.** No \`TMDB_API_READ_ACCESS_TOKEN\` or \`TMDB_API_KEY\` was present in the verification environment. The committed mappings were not re-checked against live TMDB.\n`,
  )
  console.log('TMDB verification skipped: TMDB_API_READ_ACCESS_TOKEN / TMDB_API_KEY is not configured.')
  process.exit(0)
}

const client = createTmdbClient({
  readAccessToken: token || undefined,
  apiKey: apiKey || undefined,
  minIntervalMs: 130,
})

const selected = Object.keys(map)
  .filter((id) => !onlyIds || onlyIds.has(id))
  .sort()
  .slice(0, limit)

const records = []
for (const titleId of selected) {
  const mapping = map[titleId]
  const title = titles[titleId]
  const record = {
    titleId,
    requestedTmdbId: mapping?.tmdbId ?? null,
    mediaType: mapping?.mediaType ?? null,
    requestedTitle: title?.title ?? null,
    requestedYear: title?.year ?? null,
    tmdbTitle: null,
    tmdbOriginalTitle: null,
    tmdbYear: null,
    titleMatch: false,
    yearMatch: false,
    resolved: false,
    status: 'UNVERIFIED',
    mapEvidence: mapping?.evidence ?? null,
    error: null,
    checkedAt: generatedAt,
  }

  if (!mapping || !Number.isSafeInteger(mapping.tmdbId) || mapping.tmdbId <= 0) {
    record.status = 'MISSING_MAPPING'
    record.error = 'No valid published mapping for this title id.'
    records.push(record)
    console.log(`✗ ${titleId}: missing mapping`)
    continue
  }
  if (!title) {
    record.status = 'MISSING_TITLE'
    record.error = 'The title id does not resolve to a catalogue record.'
    records.push(record)
    console.log(`✗ ${titleId}: missing catalogue record`)
    continue
  }
  if (mapping.mediaType !== 'movie' && mapping.mediaType !== 'tv') {
    record.status = 'INVALID_MEDIA_TYPE'
    record.error = 'Mapping mediaType is not movie or tv.'
    records.push(record)
    console.log(`✗ ${titleId}: invalid mediaType`)
    continue
  }

  try {
    const data = await client.request(`/${mapping.mediaType}/${mapping.tmdbId}`)
    record.tmdbTitle = mapping.mediaType === 'movie' ? data.title ?? null : data.name ?? null
    record.tmdbOriginalTitle = mapping.mediaType === 'movie' ? data.original_title ?? null : data.original_name ?? null
    record.tmdbYear = yearOf(mapping.mediaType === 'movie' ? data.release_date : data.first_air_date) ?? null
    record.titleMatch =
      normalize(record.requestedTitle) !== '' &&
      (normalize(record.requestedTitle) === normalize(record.tmdbTitle) ||
        normalize(record.requestedTitle) === normalize(record.tmdbOriginalTitle))
    record.yearMatch = Boolean(record.requestedYear) && record.requestedYear === record.tmdbYear
    record.resolved = record.titleMatch && record.yearMatch
    record.status = record.resolved ? 'VERIFIED' : 'MISMATCH'
    console.log(`${record.resolved ? '✓' : '✗'} ${titleId} ${record.requestedTitle} (${record.requestedYear ?? '—'}) → TMDB ${mapping.mediaType} ${mapping.tmdbId} · ${record.tmdbTitle} (${record.tmdbYear ?? '—'})`)
  } catch (error) {
    record.status = 'REQUEST_FAILED'
    record.error = error instanceof Error ? error.message : String(error)
    console.log(`✗ ${titleId}: ${record.error}`)
  }
  records.push(record)
}

const verified = records.filter((record) => record.resolved).length
const mismatched = records.filter((record) => record.status === 'MISMATCH').length
const failed = records.filter((record) => record.status === 'REQUEST_FAILED' || record.status === 'MISSING_MAPPING' || record.status === 'MISSING_TITLE' || record.status === 'INVALID_MEDIA_TYPE').length
const payload = {
  version: 1,
  generatedAt,
  configured: true,
  method: 'Live TMDB /movie/{id} or /tv/{id} lookup for each selected published mapping. Strict verification requires an exact normalized title (or original title) and an exact catalogue year.',
  checked: records.length,
  verified,
  mismatched,
  failed,
  records,
}
await writeFile(jsonPath, `${JSON.stringify(payload, null, 2)}\n`)

const report = `# TMDB id verification\n\nGenerated: ${generatedAt}\n\n- Mappings checked: ${records.length}\n- Verified (exact title + exact year): ${verified}\n- Title/year mismatch: ${mismatched}\n- Missing/failed: ${failed}\n\n## Method\n\nEach selected published mapping was fetched live from TMDB with \`/movie/{id}\` or \`/tv/{id}\`. A mapping is **VERIFIED** only when the normalized catalogue title equals the TMDB title or original title **and** the catalogue year equals the TMDB release/first-air year exactly. A one-year difference is reported as a mismatch here, even though the resolver job keeps its existing one-year release-date tolerance for discovery.\n\n| Title id | Catalogue title | Year | Type | TMDB id | TMDB title | TMDB year | Title | Year | Status |\n| --- | --- | ---: | --- | ---: | --- | ---: | --- | --- | --- |\n${records
  .map(
    (record) =>
      `| \`${record.titleId}\` | ${record.requestedTitle ?? '—'} | ${record.requestedYear ?? '—'} | ${record.mediaType ?? '—'} | ${record.requestedTmdbId ?? '—'} | ${record.tmdbTitle ?? '—'} | ${record.tmdbYear ?? '—'} | ${record.titleMatch ? 'yes' : 'no'} | ${record.yearMatch ? 'yes' : 'no'} | ${record.status} |`,
  )
  .join('\n')}\n\n## Security\n\nNo credential is written to this report or the JSON evidence. The job uses \`TMDB_API_READ_ACCESS_TOKEN\` or \`TMDB_API_KEY\` from the environment.\n`
await writeFile(reportPath, report)
console.log(`\nTMDB verification: ${verified}/${records.length} verified · ${mismatched} mismatch · ${failed} failed`)
if (mismatched || failed) process.exitCode = 1
