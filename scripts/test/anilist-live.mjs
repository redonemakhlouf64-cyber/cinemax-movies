/**
 * Live AniList integration checks.
 *
 * Run with: npm run provider:anilist:live
 *
 * These hit the real public endpoint, so they are kept out of the CI gate —
 * AniList currently publishes a degraded 30 requests-per-minute limit, and a
 * rate limit is not a code defect. They exist to prove real connectivity,
 * real search, real relations and real rejection of invalid ids, as opposed to
 * the unit suite which proves the logic against fixtures.
 */
import assert from 'node:assert/strict'
import { createAniListClient } from '../../src/services/providers/anilist/client.ts'
import {
  MEDIA_CORE_QUERY,
  MEDIA_ENRICHED_QUERY,
  SEARCH_ANIME_QUERY,
  normalizeAnime,
  selectAnimeMatch,
  resolveEpisodeIdentity,
} from '../../src/services/providers/anilist/anime.ts'

const results = []
let failures = 0

async function check(name, fn) {
  try {
    const detail = await fn()
    results.push({ name, ok: true, detail: detail ?? '' })
    console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ''}`)
  } catch (error) {
    failures += 1
    results.push({ name, ok: false, detail: error.message })
    console.log(`  FAIL  ${name} — ${error.message}`)
  }
}

const client = createAniListClient({ maxRetries: 2 })

await check('GraphQL connectivity without any credential', async () => {
  const data = await client.request('query { Media(id: 1) { id } }', { operation: 'Connectivity' })
  assert.equal(data.Media.id, 1)
  return 'HTTP 200, no token supplied'
})

await check('movie-analogue: anime search returns real results', async () => {
  const data = await client.request(SEARCH_ANIME_QUERY, {
    operation: 'SearchAnime',
    variables: { search: 'Cowboy Bebop', page: 1 },
  })
  const media = data.Page.media ?? []
  assert.ok(media.length > 0, 'search returned no results')
  const hit = media.find((item) => item.title?.english === 'Cowboy Bebop' || item.title?.romaji === 'Cowboy Bebop')
  assert.ok(hit, 'Cowboy Bebop not found in results')
  return `${media.length} results, top hit id=${hit.id}`
})

await check('title matching resolves a real record without guessing', async () => {
  const data = await client.request(SEARCH_ANIME_QUERY, {
    operation: 'SearchForMatch',
    variables: { search: 'Cowboy Bebop', page: 1 },
  })
  const match = selectAnimeMatch(
    { title: 'Cowboy Bebop', year: 1998 },
    (data.Page.media ?? []).map((item) => ({
      anilistId: item.id,
      titles: {
        romaji: item.title?.romaji ?? undefined,
        english: item.title?.english ?? undefined,
        native: item.title?.native ?? undefined,
      },
      synonyms: item.synonyms ?? [],
      startYear: item.startDate?.year ?? item.seasonYear ?? undefined,
    })),
  )
  assert.equal(match.confidence, 'EXACT')
  assert.equal(match.anilistId, 1)
  return `id=${match.anilistId} confidence=${match.confidence} score=${match.score}`
})

await check('a real year mismatch is rejected rather than force-matched', async () => {
  // Beyond the one-year season-straddle tolerance the match must be refused.
  const far = selectAnimeMatch({ title: 'Cowboy Bebop', year: 2005 }, [
    { anilistId: 1, titles: { english: 'Cowboy Bebop' }, synonyms: [], startYear: 1998 },
  ])
  assert.equal(far.confidence, 'NO_MATCH')
  assert.equal(far.score, 0)

  // Inside the tolerance the match is accepted but explicitly downgraded and
  // labelled, so a caller requiring certainty can still refuse it.
  const near = selectAnimeMatch({ title: 'Cowboy Bebop', year: 1999 }, [
    { anilistId: 1, titles: { english: 'Cowboy Bebop' }, synonyms: [], startYear: 1998 },
  ])
  assert.equal(near.confidence, 'YEAR_ADJUSTED')
  assert.ok(near.score < 1)
  return '1999 vs 1998 -> YEAR_ADJUSTED (0.9); 2005 vs 1998 -> NO_MATCH'
})

await check('episode metadata and episode identity agree with the published count', async () => {
  const data = await client.request(MEDIA_CORE_QUERY, { operation: 'MediaCore', variables: { id: 1 } })
  const anime = normalizeAnime(data.Media)
  assert.equal(anime.episodeCount, 26)
  const inside = resolveEpisodeIdentity({
    mediaType: anime.type,
    format: anime.format,
    episodeCount: anime.episodeCount,
    seasonNumber: 1,
    episodeNumber: 26,
  })
  const outside = resolveEpisodeIdentity({
    mediaType: anime.type,
    format: anime.format,
    episodeCount: anime.episodeCount,
    seasonNumber: 1,
    episodeNumber: 27,
  })
  assert.equal(inside.verdict, 'VERIFIED')
  assert.equal(outside.verdict, 'OUT_OF_RANGE')
  return `count=${anime.episodeCount} format=${anime.format} ep26=${inside.verdict} ep27=${outside.verdict}`
})

await check('relations are typed, so a manga adaptation is never an anime', async () => {
  const data = await client.request(MEDIA_ENRICHED_QUERY, {
    operation: 'MediaEnriched',
    variables: { id: 1, charPage: 1, staffPage: 1 },
  })
  const anime = normalizeAnime(data.Media)
  assert.ok(anime.relations.length > 0, 'no relations returned')
  const manga = anime.relations.filter((relation) => relation.type === 'MANGA')
  assert.ok(manga.length > 0, 'expected at least one MANGA adaptation relation')
  assert.ok(anime.relations.every((relation) => relation.type === 'ANIME' || relation.type === 'MANGA'))
  return `${anime.relations.length} relations, ${manga.length} typed MANGA`
})

await check('characters and staff carry real credits', async () => {
  const data = await client.request(MEDIA_ENRICHED_QUERY, {
    operation: 'MediaCredits',
    variables: { id: 1, charPage: 1, staffPage: 1 },
  })
  const anime = normalizeAnime(data.Media)
  assert.ok(anime.characters.length > 0, 'no characters returned')
  assert.ok(anime.staff.length > 0, 'no staff returned')
  const withVoice = anime.characters.filter((character) => character.voiceActor)
  return `${anime.characters.length} characters (${withVoice.length} with voice actor), ${anime.staff.length} staff`
})

await check('streaming display titles are kept apart from the episode count', async () => {
  const data = await client.request(MEDIA_ENRICHED_QUERY, {
    operation: 'MediaEpisodeTitles',
    variables: { id: 1, charPage: 1, staffPage: 1 },
  })
  const anime = normalizeAnime(data.Media)
  assert.equal(anime.episodeCount, 26)
  assert.ok(anime.streamingDisplayTitles.length > 0)
  assert.ok(anime.streamingDisplayTitles.every((title) => typeof title === 'string'))
  return `${anime.streamingDisplayTitles.length} display titles, count still ${anime.episodeCount}`
})

await check('an invalid id is rejected instead of fabricating a record', async () => {
  await assert.rejects(
    () => client.request(MEDIA_CORE_QUERY, { operation: 'InvalidId', variables: { id: 999999999 } }),
    (error) => {
      assert.equal(error.name, 'AniListApiError')
      assert.ok(error.status >= 400, `expected a client error, got ${error.status}`)
      return true
    },
  )
  return 'id 999999999 -> AniListApiError, no data returned'
})

await check('adult-flagged titles are surfaced, never silently treated as safe', async () => {
  const data = await client.request(MEDIA_CORE_QUERY, { operation: 'AdultFlag', variables: { id: 1 } })
  const anime = normalizeAnime(data.Media)
  // Field absent must read as adult-unknown -> true, so moderation still runs.
  const missing = normalizeAnime({ id: 2 })
  assert.equal(missing.isAdult, true)
  assert.equal(typeof anime.isAdult, 'boolean')
  return `id=1 isAdult=${anime.isAdult}; absent flag defaults to ${missing.isAdult}`
})

console.log('')
console.log(`AniList live checks: ${results.length - failures}/${results.length} passed`)
console.log(`Failures: ${failures}`)

const reportPath = new URL('../../reports/AGENT4_ANILIST_LIVE.md', import.meta.url)
const { writeFile } = await import('node:fs/promises')
const lines = [
  '# Agent 4 — AniList live integration checks',
  '',
  `- Generated: ${new Date().toISOString()}`,
  '- Endpoint: `https://graphql.anilist.co` (public read, no credential)',
  `- Result: **${results.length - failures}/${results.length} passed**`,
  '',
  '| Check | Result | Detail |',
  '| --- | --- | --- |',
  ...results.map((item) => `| ${item.name} | ${item.ok ? 'PASS' : 'FAIL'} | ${item.detail.replaceAll('|', '\\|')} |`),
  '',
  'These are live API results, not fixtures. A pass proves the request was',
  'accepted and the payload parsed; it does not prove any playback right.',
  '',
]
await writeFile(reportPath, lines.join('\n'))
console.log(`Report written to reports/AGENT4_ANILIST_LIVE.md`)

if (failures > 0) process.exitCode = 1
