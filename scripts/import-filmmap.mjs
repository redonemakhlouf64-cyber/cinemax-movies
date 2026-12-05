#!/usr/bin/env node
// Imports verified CC0 data from Flightmussy/filmmap-dataset into CINEMAX.
//
// DESIGN RULES (from the Phase 1 brief)
//   * Never overwrite an existing CINEMAX record or count.
//   * Never replace richer existing metadata with poorer data. Fields CINEMAX
//     already carries (countries, originalTitle, year, genres, releaseDate)
//     are left untouched — filmmap only fills what is absent.
//   * The original dataset and the generated import output stay separate:
//     input lives in .data-cache/filmmap/ (gitignored), output in
//     public/data/enrichment/ (tracked, reviewable).
//   * Every emitted record carries its own provenance and licence.
//   * Nothing is invented: a value is written only when the source states it.
//
// OUTPUT
//   public/data/enrichment/locations.json  matched titles + filming locations
//   public/data/enrichment/new-titles.json productions absent from CINEMAX
//   .data-cache/filmmap/import-summary.json  machine-readable statistics
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { classifyRecord, screenArtwork, CONTENT_POLICY_VERSION } from './lib/moderation.mjs'

const root = process.cwd()
const cacheDir = path.join(root, '.data-cache', 'filmmap')
const titlesDir = path.join(root, 'public', 'data', 'titles')
const outDir = path.join(root, 'public', 'data', 'enrichment')

const DATASET = {
  source: 'Flightmussy/filmmap-dataset',
  url: 'https://github.com/Flightmussy/filmmap-dataset',
  license: 'CC0-1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
}
// film/tv/anime only — games and manga are outside the CINEMAX catalogue.
const KINDS = new Set(['film', 'tv', 'anime'])
const KIND_TO_TYPE = { film: 'movie', tv: 'series', anime: 'anime' }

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

const clean = (value) => {
  const text = String(value ?? '').trim()
  return text.length ? text : null
}
const intOrNull = (value) => (/^-?\d+$/.test(String(value ?? '').trim()) ? Number(value) : null)

// filmmap-dataset separates multi-value fields with ';', not '|'.
// NOTE: located_places / wiki_places / verified_places are COUNTS, not lists —
// the actual names live in the corresponding *_slugs columns.
const splitList = (value) => String(value ?? '')
  .split(';')
  .map((entry) => entry.trim())
  .filter(Boolean)

/**
 * Returns filming locations with an explicit trust tier. The dataset marks
 * places as evidence-verified (verified_place_slugs + verified_source_urls)
 * or Wikipedia-derived (wiki_place_slugs + wiki_evidence_url); conflating the
 * two would overstate how well sourced a location is.
 */
function readPlaces(row, col) {
  const verified = splitList(row[col.verified_place_slugs])
  const wiki = splitList(row[col.wiki_place_slugs])
  return {
    places: verified.length ? verified : wiki,
    placeTier: verified.length ? 'verified' : (wiki.length ? 'wikipedia' : 'none'),
    verifiedCount: intOrNull(row[col.verified_places]) ?? 0,
    placeCount: intOrNull(row[col.located_places]) ?? 0,
    placeSources: verified.length
      ? splitList(row[col.verified_source_urls])
      : (clean(row[col.wiki_evidence_url]) ? [row[col.wiki_evidence_url].trim()] : []),
  }
}

// ── 1. Load the CC0 dataset ────────────────────────────────────────────────
const csvPath = path.join(cacheDir, 'productions.csv')
if (!existsSync(csvPath)) {
  console.error(`Missing ${csvPath}. Run scripts/fetch-datasets.mjs first.`)
  process.exit(1)
}
const table = parseCsv(await readFile(csvPath, 'utf8'))
const header = table[0]
const col = Object.fromEntries(header.map((name, index) => [name, index]))
const rows = table.slice(1)

// ── 2. Load the QID → IMDb bridge ─────────────────────────────────────────
const resolutionPath = path.join(cacheDir, 'qid-imdb.json')
if (!existsSync(resolutionPath)) {
  console.error(`Missing ${resolutionPath}. Run scripts/fetch-wikidata-ids.mjs first.`)
  process.exit(1)
}
const resolution = JSON.parse(await readFile(resolutionPath, 'utf8'))
const imdbByQid = new Map(
  Object.entries(resolution.results ?? {}).map(([qid, entry]) => [qid, entry.imdbIds ?? []]),
)

// ── 3. Build the CINEMAX index (imdbId → identity, nothing else) ──────────
const packFiles = (await readdir(titlesDir)).filter((name) => name.startsWith('pack-')).sort()
const cinemaxByImdb = new Map()
let cinemaxTitles = 0
for (const file of packFiles) {
  const records = JSON.parse(await readFile(path.join(titlesDir, file), 'utf8'))
  for (const record of records) {
    cinemaxTitles += 1
    if (record?.imdbId && !cinemaxByImdb.has(record.imdbId)) {
      cinemaxByImdb.set(record.imdbId, {
        id: record.id,
        title: record.title,
        year: record.year ?? null,
        type: record.type,
        countries: Array.isArray(record.countries) ? record.countries : [],
        originalTitle: record.originalTitle ?? null,
      })
    }
  }
}

// ── 4. Match ──────────────────────────────────────────────────────────────
const stats = {
  datasetRows: 0,
  skippedKind: 0,
  skippedNoQid: 0,
  unresolvedQid: 0,
  noImdbId: 0,
  matched: 0,
  newProduction: 0,
  matchedWithLocations: 0,
  matchedVerifiedLocations: 0,
  stagedByStatus: {},
  stagedHeld: 0,
  addedCountries: 0,
  alreadyHadCountries: 0,
  byKind: {},
  unmatchedExamples: [],
}
const enriched = []
const newTitles = []

for (const row of rows) {
  const qid = clean(row[col.qid])
  const kind = clean(row[col.kind]) ?? ''
  const name = clean(row[col.name]) ?? ''
  const year = intOrNull(row[col.year])

  stats.datasetRows += 1
  if (!qid) { stats.skippedNoQid += 1; continue }
  if (!KINDS.has(kind)) { stats.skippedKind += 1; continue }
  stats.byKind[kind] = (stats.byKind[kind] ?? 0) + 1

  const imdbIds = imdbByQid.get(qid)
  if (!imdbIds) { stats.unresolvedQid += 1; continue }
  if (imdbIds.length === 0) { stats.noImdbId += 1; continue }

  // Only a single unambiguous IMDb id can be trusted for an automatic join.
  if (imdbIds.length > 1) {
    if (stats.unmatchedExamples.length < 10) {
      stats.unmatchedExamples.push({ qid, name, year, reason: 'ambiguous-imdb', imdbIds })
    }
    continue
  }

  const imdbId = imdbIds[0]
  const existing = cinemaxByImdb.get(imdbId)

  const placeData = readPlaces(row, col)
  const wikipedia = clean(row[col.wikipedia])
  const description = clean(row[col.description])
  const sitelinks = intOrNull(row[col.sitelinks])
  const filmmapCountries = splitList(row[col.countries_only])

  if (existing) {
    stats.matched += 1
    const record = {
      id: existing.id,
      imdbId,
      wikidataId: qid,
      kind,
      // filmmap states these; CINEMAX does not carry them today.
      wikipedia: wikipedia ?? null,
      description: description ?? null,
      sitelinks: sitelinks ?? null,
      places: placeData.places,
      placeTier: placeData.placeTier,
      placeSources: placeData.placeSources,
      source: DATASET,
    }
    if (record.places.length) stats.matchedWithLocations += 1
    if (record.placeTier === 'verified') stats.matchedVerifiedLocations += 1

    // Additive only: fill `countries` solely when CINEMAX has none, and
    // record which source supplied it so nothing is silently replaced.
    if (existing.countries.length === 0 && filmmapCountries.length > 0) {
      record.countries = filmmapCountries
      record.countriesSource = 'filmmap-dataset'
      stats.addedCountries += 1
    } else if (existing.countries.length > 0) {
      stats.alreadyHadCountries += 1
    }

    // The enrichment itself is screened, and the record documents that fact.
    // It never re-decides the host title's own safety status: an existing
    // SAFE title stays SAFE, an existing REVIEW title stays REVIEW.
    const screened = classifyRecord({
      title: existing.title,
      description: description ?? '',
      genres: [],
      tags: [],
      poster: '',
      artworkStatus: screenArtwork({ url: '' }),
      kind,
      source: 'filmmap-dataset',
    })
    record.moderationStatus = screened.moderationStatus
    record.moderationReason = screened.moderationReason
    record.moderationSource = screened.moderationSource
    record.moderationConfidence = screened.moderationConfidence
    record.contentPolicyVersion = screened.contentPolicyVersion
    record.lastModerationCheck = screened.lastModerationCheck
    record.hostTitleModerationUnchanged = true

    enriched.push(record)
  } else {
    stats.newProduction += 1
    // Screened BEFORE it can reach any public surface. filmmap-dataset carries
    // no poster, no age rating and no content warnings, so artwork screening
    // returns REVIEW and the record is held. This is intentional: UNKNOWN is
    // REVIEW, never SAFE, and missing evidence is not permission to publish.
    const screened = classifyRecord({
      title: name,
      description: description ?? '',
      genres: [],
      tags: [],
      isAdult: false,
      poster: '',
      artworkStatus: screenArtwork({ url: '' }),
      kind,
      source: 'filmmap-dataset',
    })
    const staged = {
      wikidataId: qid,
      imdbId,
      kind,
      type: KIND_TO_TYPE[kind] ?? 'movie',
      title: name,
      year,
      // filmmap-dataset has no original-title column; only `name` is stated,
      // so nothing is invented here.
      countries: filmmapCountries,
      description,
      wikipedia,
      places: placeData.places,
      placeTier: placeData.placeTier,
      placeSources: placeData.placeSources,
      status: 'STAGED_NOT_IN_CATALOGUE',
      source: DATASET,
      moderationStatus: screened.moderationStatus,
      moderationReason: screened.moderationReason,
      moderationSource: screened.moderationSource,
      moderationConfidence: screened.moderationConfidence,
      contentPolicyVersion: screened.contentPolicyVersion,
      lastModerationCheck: screened.lastModerationCheck,
    }
    stats.stagedByStatus[staged.moderationStatus] =
      (stats.stagedByStatus[staged.moderationStatus] ?? 0) + 1
    if (staged.moderationStatus !== 'SAFE') stats.stagedHeld += 1
    newTitles.push(staged)
  }
}

// ── 5. Deduplicate on CINEMAX id ─────────────────────────────────────────
// Two different Wikidata items can legitimately resolve to the same IMDb id
// (e.g. a film and its TV adaptation). That would otherwise emit two records
// for one catalogue title. Keep the record with the most evidence and log the
// collision rather than silently dropping it.
const byId = new Map()
const collisions = []
for (const record of enriched) {
  const existing = byId.get(record.id)
  if (!existing) {
    byId.set(record.id, record)
    continue
  }
  const scoreOf = (r) =>
    (r.places?.length ?? 0) * 100
    + (r.wikipedia ? 10 : 0)
    + (r.description ? 5 : 0)
    + (r.sitelinks ?? 0)
    + (r.countries?.length ?? 0)
  const keepNew = scoreOf(record) > scoreOf(existing)
  const kept = keepNew ? record : existing
  const dropped = keepNew ? existing : record
  byId.set(record.id, kept)
  collisions.push({
    cinemaxId: record.id,
    keptQid: kept.wikidataId,
    droppedQid: dropped.wikidataId,
    imdbId: record.imdbId,
    reason: 'Two Wikidata items resolved to one IMDb id',
    droppedPlaces: dropped.places?.length ?? 0,
    keptPlaces: kept.places?.length ?? 0,
  })
}
const deduped = [...byId.values()]
stats.duplicateIdCollisions = collisions.length
stats.duplicateIdExamples = collisions.slice(0, 5)
if (collisions.length) {
  console.log(`\nDuplicate-id collisions resolved: ${collisions.length}`)
  for (const collision of collisions.slice(0, 5)) {
    console.log(`  ${collision.cinemaxId}: kept ${collision.keptQid}, dropped ${collision.droppedQid} (${collision.imdbId})`)
  }
}

// ── 6. Write (separate from the dataset, separate from the catalogue) ─────
await mkdir(outDir, { recursive: true })

const locationsOut = {
  version: '1.0.0',
  generatedAt: new Date().toISOString(),
  contentPolicyVersion: CONTENT_POLICY_VERSION,
  note: 'Additive enrichment keyed by CINEMAX id. Original catalogue packs are unmodified. Screening never changes the host title’s own safety status.',
  license: DATASET.license,
  licenseUrl: DATASET.licenseUrl,
  source: DATASET,
  wikidataBridge: {
    source: 'Wikidata P345 (IMDb id)',
    url: 'https://www.wikidata.org/w/api.php',
    retrievedAt: resolution.retrievedAt ?? null,
    note: 'QID→IMDb is required because filmmap-dataset carries no IMDb identifier.',
  },
  count: deduped.length,
  records: deduped,
}

const stagedByStatus = deduped.reduce((acc, record) => {
  acc[record.moderationStatus] = (acc[record.moderationStatus] ?? 0) + 1
  return acc
}, {})

const newOut = {
  version: '1.0.0',
  generatedAt: new Date().toISOString(),
  contentPolicyVersion: CONTENT_POLICY_VERSION,
  note: 'Productions present in filmmap-dataset but absent from the CINEMAX catalogue. STAGED ONLY — these are NOT added to public/data/titles/, so catalogue counts are unchanged.',
  moderationPolicy: 'Every staged record is screened before it can reach any public surface. UNKNOWN defaults to REVIEW, never SAFE. REVIEW and REJECTED are never returned publicly.',
  license: DATASET.license,
  licenseUrl: DATASET.licenseUrl,
  source: DATASET,
  count: newTitles.length,
  stagedByStatus,
  records: newTitles,
}

await writeFile(path.join(outDir, 'locations.json'), JSON.stringify(locationsOut))
await writeFile(path.join(outDir, 'new-titles.json'), JSON.stringify(newOut))

const summary = {
  generatedAt: locationsOut.generatedAt,
  dataset: DATASET,
  cinemaxTitlesScanned: cinemaxTitles,
  cinemaxImdbIndexSize: cinemaxByImdb.size,
  ...stats,
  enrichedWritten: deduped.length,
  newStaged: newTitles.length,
  catalogueUnchanged: true,
}
await writeFile(path.join(cacheDir, 'import-summary.json'), JSON.stringify(summary, null, 1))

console.log('─'.repeat(64))
console.log(`filmmap rows scanned        : ${stats.datasetRows}`)
console.log(`  skipped (out-of-scope kind): ${stats.skippedKind}`)
console.log(`  skipped (no QID)           : ${stats.skippedNoQid}`)
console.log(`  QID unresolved (not fetched): ${stats.unresolvedQid}`)
console.log(`  QID has no IMDb id         : ${stats.noImdbId}`)
console.log('─'.repeat(64))
console.log(`CINEMAX titles indexed      : ${cinemaxTitles}`)
console.log(`MATCHED (enriched)          : ${stats.matched}`)
console.log(`  unique after dedup        : ${deduped.length}`)
console.log(`  id collisions resolved    : ${stats.duplicateIdCollisions}`)
console.log(`  with filming locations    : ${stats.matchedWithLocations}`)
console.log(`    of which evidence-verified: ${stats.matchedVerifiedLocations}`)
console.log(`  countries filled (were empty): ${stats.addedCountries}`)
console.log(`  countries already present : ${stats.alreadyHadCountries} (left untouched)`)
console.log(`NEW (staged, not in catalogue): ${stats.newProduction}`)
console.log('─'.repeat(64))
console.log(`Content policy version      : ${CONTENT_POLICY_VERSION}`)
console.log(`Staged by moderation        : ${JSON.stringify(stats.stagedByStatus)}`)
console.log(`Staged held (not SAFE)      : ${stats.stagedHeld}`)
if (Object.keys(stats.stagedByStatus).includes('SAFE')) {
  console.log('  NOTE: staged SAFE records still require artwork + evidence before any publish step.')
}
console.log('─'.repeat(64))
console.log(`Wrote public/data/enrichment/locations.json   (${deduped.length} records)`)
console.log(`Wrote public/data/enrichment/new-titles.json  (${newTitles.length} records)`)
console.log('Catalogue packs modified: NONE')
