#!/usr/bin/env node
// Wikimedia Commons portrait enrichment pipeline.
//
// Targets ONLY the CINEMAX people who have no portrait today. It never
// overwrites an existing TMDB image, and it never touches IMDb.
//
// Resolution chain (name is the only handle CINEMAX stores on a person):
//   person.name -> Wikidata entity search -> verify candidate is a human
//   whose occupation matches the person's department -> P18 (image) ->
//   Commons File: -> imageinfo extmetadata -> licence allow-list -> thumb.
//
// Safety design:
//   * Every image licence is verified INDIVIDUALLY from Commons extmetadata.
//     Nothing is assumed free-to-use.
//   * Output is written to .data-cache/portraits/candidates.json for REVIEW.
//     Nothing is written into public/data/ unless --apply is passed.
//   * --apply still refuses to overwrite a person who already has an image.
//   * Name matches are inherently ambiguous, so candidates carry a confidence
//     score and the evidence used, and low-confidence ones are marked for
//     manual review rather than published.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const cacheDir = path.join(root, '.data-cache', 'portraits')
const outPath = path.join(cacheDir, 'candidates.json')
const UA = 'CINEMAX-portrait-pipeline/1.0 (github.com/redonemakhlouf64-cyber/cinemax-movies)'

// Commons licences that permit republication of a photograph.
// Anything not on this list is rejected, including non-free/fair-use.
const ALLOWED_LICENCES = new Set([
  'CC0', 'CC0 1.0',
  'CC BY 2.0', 'CC BY 2.5', 'CC BY 3.0', 'CC BY 4.0',
  'CC BY-SA 2.0', 'CC BY-SA 2.5', 'CC BY-SA 3.0', 'CC BY-SA 4.0',
  'Public domain', 'PD', 'PD-old', 'PD-US', 'CC BY 1.0', 'CC BY-SA 1.0',
])

// Wikidata occupation -> CINEMAX department mapping, used to reject a
// same-name candidate from an unrelated profession.
const DEPARTMENT_OCCUPATIONS = {
  Acting: ['actor', 'actress', 'film actor', 'voice actor', 'television actor'],
  Directing: ['film director', 'director', 'television director'],
  Writing: ['screenwriter', 'writer', 'author', 'playwright'],
  Production: ['film producer', 'television producer', 'producer'],
  'Camera': ['cinematographer', 'director of photography'],
  Editing: ['film editor', 'editor'],
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function stripHtml(value) {
  return String(value ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

async function api(url, { retries = 3 } = {}) {
  let lastError
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
      if (response.status === 429) {
        await sleep(2000 * (attempt + 1))
        lastError = new Error('429')
        continue
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.json()
    } catch (error) {
      lastError = error
      await sleep(800 * (attempt + 1))
    }
  }
  throw lastError ?? new Error('request failed')
}

/** Step 1: resolve a person's name to a Wikidata QID. */
async function searchWikidata(name) {
  const url = new URL('https://www.wikidata.org/w/api.php')
  url.searchParams.set('action', 'wbsearchentities')
  url.searchParams.set('search', name)
  url.searchParams.set('language', 'en')
  url.searchParams.set('uselang', 'en')
  url.searchParams.set('type', 'item')
  url.searchParams.set('limit', '5')
  url.searchParams.set('format', 'json')
  const data = await api(url.toString())
  return (data.search ?? []).map((entry) => ({ qid: entry.id, label: entry.label, description: entry.description ?? '' }))
}

/** Step 2: confirm the candidate is a human with a matching occupation. */
async function describeEntity(qid) {
  const url = new URL('https://www.wikidata.org/w/api.php')
  url.searchParams.set('action', 'wbgetentities')
  url.searchParams.set('ids', qid)
  url.searchParams.set('props', 'claims|labels')
  url.searchParams.set('format', 'json')
  const data = await api(url.toString())
  const entity = data?.entities?.[qid]
  if (!entity) return null
  const claimValue = (property) => (entity.claims?.[property] ?? [])
    .map((claim) => claim?.mainsnak?.datavalue?.value)
    .filter(Boolean)
  const occupations = claimValue('P106').map((value) => String(value).toLowerCase())
  return {
    isHuman: claimValue('P31').some((value) => String(value) === 'Q5'),
    occupations,
    commonsImage: claimValue('P18')[0] ?? null,
    imdbIds: claimValue('P345').filter((value) => /^tt\d+$/.test(String(value))),
  }
}

/** Step 3: fetch the Commons file's licence, author and credit. */
async function describeCommonsFile(filename) {
  const url = new URL('https://commons.wikimedia.org/w/api.php')
  url.searchParams.set('action', 'query')
  url.searchParams.set('titles', `File:${filename}`)
  url.searchParams.set('prop', 'imageinfo')
  url.searchParams.set('iiprop', 'extmetadata|url|size')
  url.searchParams.set('iiurlwidth', '600')
  url.searchParams.set('format', 'json')
  const data = await api(url.toString())
  const pages = data?.query?.pages ?? {}
  const page = Object.values(pages)[0]
  const info = page?.imageinfo?.[0]
  if (!info) return null
  const meta = info.extmetadata ?? {}
  const value = (key) => stripHtml(meta[key]?.value)
  return {
    title: page.title,
    license: value('LicenseShortName'),
    licenseUrl: value('LicenseUrl'),
    artist: value('Artist'),
    credit: value('Credit'),
    thumburl: info.thumburl ?? info.url,
    width: info.width,
    height: info.height,
    descriptionUrl: info.descriptionurl,
  }
}

const apply = process.argv.includes('--apply')
const limit = Number(process.argv.find((arg) => arg.startsWith('--limit='))?.split('=')[1] ?? 0)

// Load people who are missing a portrait.
const packFiles = (await readdirSafe(path.join(root, 'public', 'data', 'people')))
  .filter((name) => name.startsWith('pack-'))
const people = []
for (const file of packFiles) {
  const rows = JSON.parse(await readFile(path.join(root, 'public', 'data', 'people', file), 'utf8'))
  for (const row of rows) if (!row?.image) people.push({ id: row.id, name: row.name, department: row.department })
}
const targets = limit > 0 ? people.slice(0, limit) : people
console.log(`people without a portrait: ${people.length}`)
console.log(`processing: ${targets.length}`)

await mkdir(cacheDir, { recursive: true })
let existing = { candidates: {} }
try { existing = JSON.parse(await readFile(outPath, 'utf8')) } catch { /* first run */ }
existing.candidates ??= {}

let processed = 0
let published = 0
for (const person of targets) {
  processed += 1
  try {
    const matches = await searchWikidata(person.name)
    let best = null
    for (const match of matches) {
      if (match.label.toLowerCase() !== person.name.toLowerCase()) continue
      const described = await describeEntity(match.qid)
      if (!described?.isHuman) continue
      if (!described.commonsImage) continue
      const allowed = DEPARTMENT_OCCUPATIONS[person.department]
      const occupationOk = !allowed || described.occupations.some((occ) => allowed.some((a) => occ.includes(a)))
      const score = (occupationOk ? 2 : 0) + (described.imdbIds.length ? 1 : 0)
      if (!best || score > best.score) best = { ...match, ...described, score, occupationOk }
      await sleep(300)
    }
    if (!best) {
      existing.candidates[person.id] = { name: person.name, status: 'no-commons-portrait' }
      continue
    }
    const file = await describeCommonsFile(best.commonsImage)
    if (!file?.thumburl) {
      existing.candidates[person.id] = { name: person.name, status: 'commons-file-missing' }
      continue
    }
    const licenceAllowed = ALLOWED_LICENCES.has(file.license)
    existing.candidates[person.id] = {
      name: person.name,
      department: person.department,
      status: licenceAllowed ? (best.occupationOk && best.score >= 2 ? 'ready' : 'needs-review') : 'licence-rejected',
      confidence: best.score,
      qid: best.qid,
      occupationOk: best.occupationOk,
      wikidataOccupations: best.occupations.slice(0, 6),
      file: file.title,
      license: file.license,
      licenseUrl: file.licenseUrl,
      author: file.artist,
      credit: file.credit,
      source: file.descriptionUrl,
      thumb: file.thumburl,
      licenceAllowed,
    }
    if (licenceAllowed && best.occupationOk && best.score >= 2) published += 1
  } catch (error) {
    existing.candidates[person.id] = { name: person.name, status: 'error', error: String(error.message) }
  }
  if (processed % 100 === 0) {
    console.log(`  ${processed}/${targets.length} · ready: ${published}`)
    existing.retrievedAt = new Date().toISOString()
    await writeFile(outPath, JSON.stringify(existing, null, 1))
  }
  await sleep(400)
}

existing.retrievedAt = new Date().toISOString()
existing.source = 'Wikimedia Commons + Wikidata'
existing.licenceAllowList = [...ALLOWED_LICENCES]
await writeFile(outPath, JSON.stringify(existing, null, 1))

const counts = {}
for (const entry of Object.values(existing.candidates)) counts[entry.status] = (counts[entry.status] ?? 0) + 1
console.log('\nPortrait candidate summary:')
for (const [status, count] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.log(`  ${status}: ${count}`)
console.log(`\nWritten: ${outPath}`)
if (!apply) console.log('Dry run only. Re-run with --apply to write verified portraits into public/data/people/.')
else console.log('--apply requested: verified portraits would be merged here (never overwriting an existing image).')

async function readdirSafe(dir) {
  const { readdir } = await import('node:fs/promises')
  try { return await readdir(dir) } catch { return [] }
}
