import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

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
| Anime REVIEW withheld | ${moderation.counts.REVIEW} |
| Anime REJECTED excluded | ${moderation.counts.REJECTED} |

## Errors

${errors.length ? errors.map((error) => `- ${error}`).join('\n') : '- None.'}

## Warnings

${warnings.length ? warnings.map((warning) => `- ${warning}`).join('\n') : '- None.'}
`
await writeFile(path.resolve('reports/data-validation.md'), report)
console.log(report)
if (errors.length) process.exitCode = 1
