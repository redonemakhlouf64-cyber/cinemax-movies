import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { REQUIRED_MODERATION_FIELDS, CONTENT_POLICY_VERSION, HIDDEN_STATUSES } from './lib/moderation.mjs'

const OUT = path.resolve('public/data')
const errors = []
const warnings = []
const stats = {}

function hashId(id) {
  let hash = 0x811c9dc5
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash % 512
}

async function readJson(file) {
  return JSON.parse(await readFile(path.join(OUT, file), 'utf8'))
}

const manifest = await readJson('manifest.json')
const home = await readJson('home.json')
const moderation = await readJson('moderation/summary.json')
const streamingConfig = JSON.parse(await readFile(path.resolve('config', 'public-domain-films.json'), 'utf8'))

stats.manifest = manifest.counts
stats.animeModeration = moderation.counts

if (moderation.counts.SAFE !== manifest.counts.anime) {
  errors.push(`Anime count mismatch: manifest ${manifest.counts.anime}, audit SAFE ${moderation.counts.SAFE}`)
}
if (moderation.counts.REVIEW + moderation.counts.REJECTED > 0) {
  warnings.push(`Withheld anime: ${moderation.counts.REVIEW} REVIEW, ${moderation.counts.REJECTED} REJECTED`)
}

const titlePacks = (await readdir(path.join(OUT, 'titles'))).filter((file) => file.endsWith('.json')).sort()
const peoplePacks = (await readdir(path.join(OUT, 'people'))).filter((file) => /^pack-\d+\.json$/.test(file)).sort()
if (titlePacks.length !== 512) errors.push(`Expected 512 title packs, found ${titlePacks.length}`)
if (peoplePacks.length !== 512) errors.push(`Expected 512 people packs, found ${peoplePacks.length}`)

const titles = []
for (const file of titlePacks) {
  const packIndex = Number(file.match(/pack-(\d+)/)?.[1])
  const items = JSON.parse(await readFile(path.join(OUT, 'titles', file), 'utf8'))
  for (const title of items) {
    titles.push(title)
    if (hashId(title.id) !== packIndex) errors.push(`Pack mismatch for ${title.id}: expected pack-${hashId(title.id)}`)
    if (!title.id || !title.title) errors.push(`Title missing id or name in ${file}`)
    if (!['movie', 'series', 'anime'].includes(title.type)) errors.push(`Bad type for ${title.id}: ${title.type}`)
    if (title.type === 'anime' && title.safety !== 'SAFE') errors.push(`Unsafe anime published: ${title.id}`)
    if (!title.provenance?.sourceName) errors.push(`Missing provenance for ${title.id}`)
  }
}
if (titles.length !== manifest.counts.titles) errors.push(`Title total mismatch: ${titles.length} vs ${manifest.counts.titles}`)
if (new Set(titles.map((title) => title.id)).size !== titles.length) errors.push('Duplicate title IDs found')
stats.titles = titles.length
stats.withCast = titles.filter((title) => title.cast?.length).length
stats.withDirectors = titles.filter((title) => title.directors?.length).length
stats.withPoster = titles.filter((title) => title.poster).length
if (stats.withCast < 1000) errors.push(`Cast enrichment unexpectedly low: ${stats.withCast}`)

const people = []
for (const file of peoplePacks) {
  const items = JSON.parse(await readFile(path.join(OUT, 'people', file), 'utf8'))
  people.push(...items)
}
if (people.length !== manifest.counts.people) errors.push(`People total mismatch: ${people.length} vs ${manifest.counts.people}`)
const peopleIds = new Set(people.map((person) => person.id))
let orphanLinks = 0
let personLinks = 0
for (const title of titles) {
  for (const credit of [...(title.cast ?? []), ...(title.directors ?? []), ...(title.writers ?? []), ...(title.producers ?? [])]) {
    if (!credit.id) continue
    personLinks += 1
    if (!peopleIds.has(credit.id)) orphanLinks += 1
  }
}
stats.people = people.length
stats.personCreditLinks = personLinks
stats.orphanPersonLinks = orphanLinks
if (orphanLinks > 0) errors.push(`${orphanLinks} credit links point to unpublished people`)

const searchManifest = await readJson('search/index.json')
const peopleSearchManifest = await readJson('people/search/index.json')
for (const shard of searchManifest.shards) {
  try {
    await readFile(path.join(OUT, 'search', `${shard.key}.json`))
  } catch {
    errors.push(`Missing title search shard: ${shard.key}`)
  }
}
for (const shard of peopleSearchManifest.shards) {
  try {
    await readFile(path.join(OUT, 'people', 'search', `${shard.key}.json`))
  } catch {
    errors.push(`Missing people search shard: ${shard.key}`)
  }
}
stats.searchShards = searchManifest.shards.length
stats.peopleSearchShards = peopleSearchManifest.shards.length
stats.searchTotal = searchManifest.total
if (searchManifest.total !== titles.length) errors.push(`Search total mismatch: ${searchManifest.total}`)

const sectionKeys = new Set(home.sections.map((section) => section.key))
for (const key of ['trending', 'popular_tv', 'top_movies', 'top_series', 'animation', 'anime', 'international', 'recent', 'upcoming', 'genres', 'people', 'editorial']) {
  if (!sectionKeys.has(key)) errors.push(`Homepage section missing: ${key}`)
}
for (const section of home.sections) {
  if (section.items.length && section.items.some((item) => !item.id || !item.title)) errors.push(`Invalid card in section ${section.key}`)
}
stats.homeSections = home.sections.length
stats.homeCards = home.sections.reduce((total, section) => total + section.items.length, 0)

// Verified internal playback. This validates structure, licences, media URLs
// and local subtitle assets. The network-level range-request proof is written
// by scripts/import-streaming.mjs, not repeated on every data check.
const streaming = await readJson('streaming/catalog.json')
const streamingIds = Object.keys(streaming.titles ?? {})
stats.streamingTitles = streamingIds.length
stats.streamingSources = 0
stats.subtitleTracks = 0
const subtitleLanguages = new Set()
if (streaming.stats?.verifiedTitles !== streamingIds.length) {
  errors.push(`Streaming stats mismatch: ${streaming.stats?.verifiedTitles} verified vs ${streamingIds.length} entries`)
}
const expectedStreamingTitles = streamingConfig.films.length
if (streamingIds.length !== expectedStreamingTitles) {
  errors.push(`Expected ${expectedStreamingTitles} verified playback titles from config, found ${streamingIds.length}`)
}
const pilotFilms = streamingConfig.films.filter((film) => film.pilot === 'animation-media-pilot')
const titleById = new Map(titles.map((title) => [title.id, title]))
for (const film of pilotFilms) {
  if (!streaming.titles?.[film.titleId]) errors.push(`Pilot title is not playable: ${film.titleId}`)
  const title = titleById.get(film.titleId)
  if (!title) errors.push(`Pilot title is not in catalogue: ${film.titleId}`)
  else if (!(title.genres ?? []).includes('Animation')) errors.push(`Pilot title is not animation: ${film.titleId}`)
}
const streamingTitleIds = new Set()
const streamingSourceIds = new Set()
for (const [titleId, entry] of Object.entries(streaming.titles ?? {})) {
  if (streamingTitleIds.has(titleId)) errors.push(`Duplicate streaming title: ${titleId}`)
  streamingTitleIds.add(titleId)
  if (!titles.some((title) => title.id === titleId)) errors.push(`Streaming title not in catalogue: ${titleId}`)
  if (entry.status !== 'INTERNAL_PLAYBACK_ALLOWED') errors.push(`Streaming title not playable: ${titleId} (${entry.status})`)
  if (!Array.isArray(entry.sources) || entry.sources.length === 0) errors.push(`Streaming title has no source: ${titleId}`)
  for (const source of entry.sources ?? []) {
    stats.streamingSources += 1
    if (streamingSourceIds.has(source.id)) errors.push(`Duplicate streaming source id: ${source.id}`)
    streamingSourceIds.add(source.id)
    if (source.authorization !== 'INTERNAL_PLAYBACK_ALLOWED') errors.push(`Source authorization is not internal: ${source.id}`)
    if (source.evidence?.httpStatus !== 206) errors.push(`Source lacks a ranged HTTP 206 proof: ${source.id} (${source.evidence?.httpStatus ?? 'none'})`)
    if (!(source.evidence?.bytesRead > 0)) errors.push(`Source range proof read no bytes: ${source.id}`)
    if (!(source.bytes > 0)) errors.push(`Source has no byte size: ${source.id}`)
    if (!(source.durationSeconds > 0)) errors.push(`Source has no duration: ${source.id}`)
    if (!/^https:\/\//.test(source.url ?? '')) errors.push(`Source is not HTTPS: ${source.id}`)
    if (!source.mimeType?.startsWith('video/')) errors.push(`Source has no video MIME type: ${source.id}`)
    if (!source.license) errors.push(`Source has no licence: ${source.id}`)
    if (!source.rightsHolder) errors.push(`Source has no rights holder: ${source.id}`)
    if (!source.jurisdiction) errors.push(`Source has no jurisdiction: ${source.id}`)
    for (const track of source.subtitles ?? []) {
      stats.subtitleTracks += 1
      subtitleLanguages.add(track.language)
      if (!track.verified) errors.push(`Unverified subtitle exposed: ${source.id}/${track.language}`)
      if (track.format !== 'vtt') errors.push(`Unsupported subtitle format: ${source.id}/${track.language}`)
      if (!track.license) errors.push(`Subtitle has no licence: ${source.id}/${track.language}`)
      const subtitlePath = path.resolve('public', track.url.replace(/^\//, ''))
      try {
        const content = await readFile(subtitlePath, 'utf8')
        if (!content.startsWith('WEBVTT')) errors.push(`Subtitle is not WEBVTT: ${track.url}`)
      } catch {
        errors.push(`Missing subtitle asset: ${track.url}`)
      }
      if (track.rtl && !['ar', 'he', 'fa', 'ur'].includes(track.language)) {
        errors.push(`RTL flag on unexpected language: ${track.language}`)
      }
    }
  }
}
stats.subtitleLanguages = subtitleLanguages.size
if (stats.subtitleTracks !== 15) errors.push(`Expected 15 verified subtitle tracks, found ${stats.subtitleTracks}`)
if (!subtitleLanguages.has('ar')) errors.push('Arabic subtitle track is missing')

// Episode metadata is independent from playback availability. Every published
// episode is allowed to be unavailable, but its numbering and relationships
// must be internally consistent.
const episodeIndex = await readJson('episodes/index.json')
const episodeSummary = await readJson('episodes/summary.json')
const episodeFiles = (await readdir(path.join(OUT, 'episodes'))).filter((file) => /^t-\d+\.json$/.test(file))
let episodeTotal = 0
let episodeSeasons = 0
let episodeNumberingErrors = 0
let episodeUnnumbered = 0
let duplicateEpisodeIds = 0
let episodeOrphanSeries = 0
for (const file of episodeFiles) {
  const data = JSON.parse(await readFile(path.join(OUT, 'episodes', file), 'utf8'))
  if (!titles.some((title) => title.id === data.titleId)) episodeOrphanSeries += 1
  const seriesEpisodeIds = new Set()
  const seasonNumbers = new Set()
  for (const season of data.seasons ?? []) {
    episodeSeasons += 1
    if (seasonNumbers.has(season.season)) errors.push(`Duplicate season ${season.season} in ${data.titleId}`)
    seasonNumbers.add(season.season)
    const episodeNumbers = new Set()
    for (const episode of season.episodes ?? []) {
      episodeTotal += 1
      if (!episode.id) errors.push(`Episode missing ID in ${data.titleId}`)
      if (episode.number === null || episode.number === undefined) {
        // IMDb sometimes lists TV films and specials without an episode number.
        // They are real episodes, but they must be labelled as unnumbered rather
        // than silently becoming episode 0 or creating a duplicate number.
        episodeUnnumbered += 1
      } else {
        if (!Number.isInteger(episode.number) || episode.number < 0) episodeNumberingErrors += 1
        if (episodeNumbers.has(episode.number)) episodeNumberingErrors += 1
        episodeNumbers.add(episode.number)
      }
      if (seriesEpisodeIds.has(episode.id)) duplicateEpisodeIds += 1
      seriesEpisodeIds.add(episode.id)
      if (!episode.title) errors.push(`Episode missing title in ${data.titleId}`)
      if (episode.runtime !== null && episode.runtime !== undefined && (!Number.isFinite(episode.runtime) || episode.runtime <= 0)) {
        errors.push(`Invalid episode runtime in ${data.titleId}: ${episode.runtime}`)
      }
      if (episode.year !== null && episode.year !== undefined && (episode.year < 1900 || episode.year > 2035)) {
        errors.push(`Invalid episode year in ${data.titleId}: ${episode.year}`)
      }
    }
  }
  const summary = episodeSummary[data.titleId]
  if (!summary) errors.push(`Episode summary missing for ${data.titleId}`)
  else if (summary.episodes !== (data.seasons ?? []).reduce((total, season) => total + (season.episodes?.length ?? 0), 0)) {
    errors.push(`Episode summary count mismatch for ${data.titleId}`)
  }
}
stats.episodeFiles = episodeFiles.length
stats.episodes = episodeTotal
stats.episodeSeasons = episodeSeasons
stats.episodeNumberingErrors = episodeNumberingErrors
stats.episodeUnnumbered = episodeUnnumbered
stats.duplicateEpisodeIds = duplicateEpisodeIds
stats.episodeOrphanSeries = episodeOrphanSeries
if (episodeIndex.seriesWithEpisodes !== episodeFiles.length) errors.push(`Episode index count mismatch: ${episodeIndex.seriesWithEpisodes} vs ${episodeFiles.length}`)
if (episodeIndex.seriesTotal !== manifest.counts.series) errors.push(`Episode index series total mismatch: ${episodeIndex.seriesTotal}`)
if (episodeTotal !== manifest.counts.episodes) errors.push(`Episode total mismatch: ${episodeTotal} vs ${manifest.counts.episodes}`)
if (episodeTotal !== episodeIndex.episodeTotal) errors.push(`Episode index total mismatch: ${episodeIndex.episodeTotal}`)
if (episodeNumberingErrors > 0) errors.push(`${episodeNumberingErrors} invalid or duplicate episode numbers`)
if (duplicateEpisodeIds > 0) errors.push(`${duplicateEpisodeIds} duplicate episode IDs within series`)
if (episodeOrphanSeries > 0) errors.push(`${episodeOrphanSeries} episode files point to missing series`)

// ── filmmap enrichment (additive; catalogue packs must stay untouched) ─────
const titleIds = new Set(titles.map((title) => title.id))
const titleImdbIds = new Set(titles.map((title) => title.imdbId).filter(Boolean))
const enrichmentStats = { present: false, enriched: 0, staged: 0, verifiedPlaces: 0 }

async function readOptional(file) {
  try {
    return JSON.parse(await readFile(path.join(OUT, 'enrichment', file), 'utf8'))
  } catch {
    return null
  }
}

const locationsFile = await readOptional('locations.json')
const newTitlesFile = await readOptional('new-titles.json')

if (locationsFile) {
  enrichmentStats.present = true
  enrichmentStats.enriched = locationsFile.records?.length ?? 0
  if (locationsFile.license !== 'CC0-1.0') {
    errors.push(`Enrichment licence is not CC0-1.0: ${locationsFile.license}`)
  }
  if (!locationsFile.source?.url) errors.push('Enrichment missing source URL')
  const seen = new Set()
  for (const record of locationsFile.records ?? []) {
    if (!titleIds.has(record.id)) errors.push(`Enrichment references unknown title: ${record.id}`)
    if (seen.has(record.id)) errors.push(`Duplicate enrichment record: ${record.id}`)
    seen.add(record.id)
    if (!record.wikidataId || !/^Q\d+$/.test(record.wikidataId)) {
      errors.push(`Enrichment record ${record.id} has no valid Wikidata QID`)
    }
    if (!record.source?.license) errors.push(`Enrichment record ${record.id} missing licence`)
    if (record.hostTitleModerationUnchanged !== true) {
      errors.push(`Enrichment record ${record.id} must declare hostTitleModerationUnchanged`)
    }
    for (const field of REQUIRED_MODERATION_FIELDS) {
      if (record[field] === undefined || record[field] === null || record[field] === '') {
        errors.push(`Enrichment record ${record.id} missing required moderation field: ${field}`)
      }
    }
    if (record.contentPolicyVersion !== CONTENT_POLICY_VERSION) {
      errors.push(`Enrichment record ${record.id} has stale policy ${record.contentPolicyVersion}`)
    }
    if (record.placeTier === 'verified') enrichmentStats.verifiedPlaces += 1
    if (record.placeTier === 'verified' && !(record.placeSources ?? []).length) {
      errors.push(`Verified locations without a source URL: ${record.id}`)
    }
    if (record.countriesSource && record.countriesSource !== 'filmmap-dataset') {
      errors.push(`Unexpected countries source on ${record.id}: ${record.countriesSource}`)
    }
  }
}

if (newTitlesFile) {
  enrichmentStats.present = true
  enrichmentStats.staged = newTitlesFile.records?.length ?? 0
  enrichmentStats.stagedByStatus = {}
  for (const record of newTitlesFile.records ?? []) {
    if (titleImdbIds.has(record.imdbId)) {
      errors.push(`Staged new title already exists in catalogue: ${record.imdbId} (${record.wikidataId})`)
    }
    if (record.status !== 'STAGED_NOT_IN_CATALOGUE') {
      errors.push(`Staged title ${record.wikidataId} has unexpected status ${record.status}`)
    }
    for (const field of REQUIRED_MODERATION_FIELDS) {
      if (record[field] === undefined || record[field] === null || record[field] === '') {
        errors.push(`Staged title ${record.wikidataId} missing required moderation field: ${field}`)
      }
    }
    if (record.contentPolicyVersion !== CONTENT_POLICY_VERSION) {
      errors.push(`Staged title ${record.wikidataId} has stale policy ${record.contentPolicyVersion}`)
    }
    const status = record.moderationStatus
    enrichmentStats.stagedByStatus[status] = (enrichmentStats.stagedByStatus[status] ?? 0) + 1
    // A staged record is never published, so it must never be SAFE by default.
    if (status === 'SAFE') {
      warnings.push(`Staged title ${record.wikidataId} classified SAFE — must not be published without artwork and evidence review`)
    }
    if (!HIDDEN_STATUSES.has(status) && status !== 'SAFE') {
      errors.push(`Staged title ${record.wikidataId} has unknown moderation status: ${status}`)
    }
  }
  enrichmentStats.stagedHidden = (enrichmentStats.stagedByStatus.REVIEW ?? 0)
    + (enrichmentStats.stagedByStatus.REJECTED ?? 0)
}

// The whole point of the policy gate is that only SAFE records are published.
// The absolute count is intentionally NOT asserted here: the catalogue is
// expected to grow as sources are added, and pinning it would either block
// legitimate expansion or hide an unintended wipe. What must never change is
// that nothing unsafe is public.
const unsafePublished = titles.filter(
  (title) => title.moderationStatus && title.moderationStatus !== 'SAFE',
)
if (unsafePublished.length > 0) {
  errors.push(`${unsafePublished.length} non-SAFE titles published, e.g. ${unsafePublished.slice(0, 3).map((t) => `${t.id}:${t.moderationStatus}`).join(', ')}`)
}
const unclassified = titles.filter((title) => !title.moderationStatus)
if (unclassified.length > 0) {
  errors.push(`${unclassified.length} published titles carry no moderation verdict`)
}
if (titles.length < 1000) errors.push(`Catalogue unexpectedly small: ${titles.length}`)
stats.policyVersion = CONTENT_POLICY_VERSION
stats.unsafePublished = unsafePublished.length
stats.unclassified = unclassified.length

if (enrichmentStats.present) {
  stats.enrichmentEnriched = enrichmentStats.enriched
  stats.enrichmentStaged = enrichmentStats.staged
  stats.enrichmentVerifiedPlaces = enrichmentStats.verifiedPlaces
  stats.enrichmentStagedHidden = enrichmentStats.stagedHidden ?? 0
  stats.enrichmentStagedByStatus = JSON.stringify(enrichmentStats.stagedByStatus ?? {})
}

await mkdir(path.resolve('reports'), { recursive: true })
const report = `# Data validation

Generated: ${new Date().toISOString()}

**Result:** ${errors.length ? `${errors.length} error(s)` : 'PASS'}${warnings.length ? `, ${warnings.length} warning(s)` : ''}

## Statistics

| Metric | Value |
| --- | ---: |
| Titles | ${stats.titles} |
| Films | ${manifest.counts.movies} |
| Series | ${manifest.counts.series} |
| Anime (SAFE) | ${manifest.counts.anime} |
| People | ${stats.people} |
| Titles with cast | ${stats.withCast} |
| Titles with directors | ${stats.withDirectors} |
| Titles with poster | ${stats.withPoster} |
| Valid person-credit links | ${stats.personCreditLinks} |
| Orphan person-credit links | ${stats.orphanPersonLinks} |
| Homepage sections | ${stats.homeSections} |
| Homepage cards | ${stats.homeCards} |
| Title search shards | ${stats.searchShards} |
| People search shards | ${stats.peopleSearchShards} |
| Search index total | ${stats.searchTotal} |
| Verified playback titles | ${stats.streamingTitles} |
| Verified playback sources | ${stats.streamingSources} |
| Verified subtitle tracks | ${stats.subtitleTracks} (${stats.subtitleLanguages} languages) |
| Series with episode metadata | ${stats.episodeFiles} |
| Episodes | ${stats.episodes.toLocaleString('en-US')} |
| Seasons | ${stats.episodeSeasons.toLocaleString('en-US')} |
| Episode numbering errors | ${stats.episodeNumberingErrors} |
| Unnumbered specials / TV films | ${stats.episodeUnnumbered.toLocaleString('en-US')} |
| Duplicate episode IDs | ${stats.duplicateEpisodeIds} |
| Anime REVIEW withheld | ${moderation.counts.REVIEW} |
| Anime REJECTED excluded | ${moderation.counts.REJECTED} |
| Filmmap enriched titles | ${stats.enrichmentEnriched ?? '—'} |
| Filmmap staged (not in catalogue) | ${stats.enrichmentStaged ?? '—'} |
| Staged held (REVIEW/REJECTED) | ${stats.enrichmentStagedHidden ?? '—'} |
| Evidence-verified locations | ${stats.enrichmentVerifiedPlaces ?? '—'} |
| Content policy version | ${CONTENT_POLICY_VERSION} |

## Errors

${errors.length ? errors.map((error) => `- ${error}`).join('\n') : '- None.'}

## Warnings

${warnings.length ? warnings.map((warning) => `- ${warning}`).join('\n') : '- None.'}
`
await writeFile(path.resolve('reports/data-validation.md'), report)
console.log(report)
if (errors.length) process.exitCode = 1
