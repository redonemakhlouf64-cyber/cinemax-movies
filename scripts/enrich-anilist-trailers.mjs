import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const packDir = path.join(root, 'public', 'data', 'titles')
const providerDir = path.join(root, 'public', 'data', 'providers')
const outputPath = path.join(providerDir, 'anilist-trailers.json')
const reportPath = path.join(root, 'reports', 'ANILIST_TRAILERS.md')
const endpoint = 'https://graphql.anilist.co'
const BATCH_SIZE = 50
const MIN_INTERVAL_MS = 700
const YOUTUBE_KEY = /^[A-Za-z0-9_-]{11}$/

const args = new Set(process.argv.slice(2))
const limitArg = process.argv.find((arg) => arg.startsWith('--limit='))
const limit = args.has('--all') ? Infinity : limitArg ? Math.max(1, Number(limitArg.split('=')[1]) || 500) : Infinity

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function loadAnime() {
  const anime = []
  for (const file of (await readdir(packDir)).filter((name) => /^pack-\d+\.json$/.test(name)).sort()) {
    const records = JSON.parse(await readFile(path.join(packDir, file), 'utf8'))
    for (const record of records) {
      if (record.type !== 'anime') continue
      const id = Number(record.sourceId)
      if (Number.isSafeInteger(id) && id > 0) anime.push({ titleId: record.id, anilistId: id, title: record.title })
    }
  }
  return anime.slice(0, limit)
}

async function requestTrailers(ids) {
  const query = `query ($ids: [Int]) {
    Page(perPage: ${ids.length}) {
      media(id_in: $ids, type: ANIME) {
        id
        trailer { id site }
      }
    }
  }`
  let lastError
  for (let attempt = 0; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': 'CINEMAX-trailer-enrichment/1.0 (+https://github.com/redonemakhlouf64-cyber/cinemax-movies)',
        },
        body: JSON.stringify({ query, variables: { ids } }),
      })
      if (response.ok) {
        const payload = await response.json()
        if (Array.isArray(payload?.errors) && payload.errors.length) {
          throw new Error(payload.errors.map((error) => error?.message).filter(Boolean).join('; ') || 'AniList GraphQL error')
        }
        return payload?.data?.Page?.media ?? []
      }
      if (response.status === 429 || response.status >= 500) {
        const retryAfter = Number(response.headers.get('retry-after') ?? '0')
        await wait(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt)
        continue
      }
      throw new Error(`AniList request failed (${response.status})`)
    } catch (error) {
      lastError = error
      if (attempt < 3) await wait(1000 * 2 ** attempt)
    }
  }
  throw lastError instanceof Error ? lastError : new Error('AniList request failed')
}

const anime = await loadAnime()
const byAniListId = new Map(anime.map((record) => [record.anilistId, record]))
const titles = {}
const unresolved = []
const stats = { requested: anime.length, batches: 0, trailers: 0, skippedSites: 0, missing: 0, failed: 0 }

for (let index = 0; index < anime.length; index += BATCH_SIZE) {
  const batch = anime.slice(index, index + BATCH_SIZE)
  const ids = batch.map((record) => record.anilistId)
  try {
    const media = await requestTrailers(ids)
    stats.batches += 1
    const seen = new Set()
    for (const entry of media) {
      const local = byAniListId.get(entry?.id)
      if (!local) continue
      seen.add(entry.id)
      const site = String(entry?.trailer?.site ?? '').toLowerCase()
      const key = entry?.trailer?.id
      if (site !== 'youtube') {
        if (site) stats.skippedSites += 1
        continue
      }
      if (typeof key !== 'string' || !YOUTUBE_KEY.test(key)) {
        stats.skippedSites += 1
        continue
      }
      titles[local.titleId] = { anilistId: local.anilistId, key, site: 'youtube' }
      stats.trailers += 1
    }
    for (const record of batch) {
      if (!seen.has(record.anilistId)) {
        stats.missing += 1
        unresolved.push({ id: record.titleId, title: record.title, reason: 'AniList returned no record for this id' })
      }
    }
    console.log(`✓ batch ${stats.batches}: ${media.length} records, ${Object.keys(titles).length} trailers so far`)
  } catch (error) {
    stats.failed += 1
    for (const record of batch) {
      unresolved.push({ id: record.titleId, title: record.title, reason: error instanceof Error ? error.message : String(error) })
    }
    console.log(`✗ batch ${stats.batches + 1}: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (index + BATCH_SIZE < anime.length) await wait(MIN_INTERVAL_MS)
}

await mkdir(providerDir, { recursive: true })
await writeFile(
  outputPath,
  `${JSON.stringify(
    {
      version: 1,
      generatedAt: new Date().toISOString(),
      source: 'AniList GraphQL API v2',
      sourceUrl: 'https://anilist.co/',
      method: 'Server-side AniList Page.media(id_in:) batches. Only YouTube trailer ids are published; other sites and missing trailers are omitted. AniList does not mark trailers as official, so the UI labels them as trailers, not official trailers.',
      attribution: 'Trailer metadata from AniList. Trailer video hosted by YouTube.',
      titles,
    },
    null,
    2,
  )}\n`,
)

await mkdir(path.dirname(reportPath), { recursive: true })
await writeFile(
  reportPath,
  `# AniList trailers

Generated: ${new Date().toISOString()}

- Anime records requested: ${stats.requested}
- Batches completed: ${stats.batches}
- YouTube trailer records published: ${stats.trailers}
- Missing AniList records: ${stats.missing}
- Non-YouTube or invalid trailer ids skipped: ${stats.skippedSites}
- Failed batches: ${stats.failed}

## Method

The job reads the published anime records, batches their AniList ids through the documented GraphQL \`Page.media(id_in:, type: ANIME)\` query, and stores only valid YouTube trailer ids. AniList does not provide an \`official\` flag on \`MediaTrailer\`, so CINEMAX labels these as trailers rather than official trailers. No trailer URL is constructed from a title name or guessed id.

## Unresolved samples

${unresolved.slice(0, 40).map((entry) => `- \`${entry.id}\` — ${entry.title}: ${entry.reason}`).join('\n') || '- None in this run.'}

## Terms

AniList data is used under the AniList API Terms of Use with attribution. The video itself remains hosted and controlled by YouTube.
`,
)

console.log(`\nAniList trailers: ${Object.keys(titles).length} published · ${stats.missing} missing · ${stats.failed} failed batches`)
