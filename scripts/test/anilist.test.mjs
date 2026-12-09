import assert from 'node:assert/strict'
import test from 'node:test'
import { createAniListClient, AniListApiError, rateLimitWaitMs } from '../../src/services/providers/anilist/client.ts'
import {
  normalizeTitleForMatch,
  matchCandidate,
  selectAnimeMatch,
  resolveEpisodeIdentity,
  normalizeAnime,
} from '../../src/services/providers/anilist/anime.ts'

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  })
}

const noSleep = async () => {}

// ---------------------------------------------------------------------------
// Title normalization and matching
// ---------------------------------------------------------------------------

test('normalizes titles across case, punctuation, diacritics and width', () => {
  assert.equal(normalizeTitleForMatch('  Cowboy Bebop!! '), 'cowboy bebop')
  assert.equal(normalizeTitleForMatch('Attack on Titan'), normalizeTitleForMatch('ATTACK ON TITAN'))
  // Full-width Latin folds to half-width under NFKC.
  assert.equal(normalizeTitleForMatch('ＣＬＡＮＮＡＤ'), 'clannad')
  // Combining marks are stripped, so composed and decomposed forms agree.
  assert.equal(normalizeTitleForMatch('Kimi no Na wa'), normalizeTitleForMatch('Kimi no Na\u0301 wa'))
})

test('does not fuzzy away real title differences', () => {
  assert.notEqual(normalizeTitleForMatch('Death Note'), normalizeTitleForMatch('Note Death'))
})

const candidate = (overrides = {}) => ({
  anilistId: 1,
  titles: { romaji: 'Cowboy Bebop', english: 'Cowboy Bebop', native: 'カウボーイビバップ' },
  synonyms: ['Kowboj Bebop'],
  startYear: 1998,
  ...overrides,
})

test('exact title plus matching year is an EXACT match', () => {
  const result = matchCandidate({ title: 'Cowboy Bebop', year: 1998 }, candidate())
  assert.equal(result.confidence, 'EXACT')
  assert.equal(result.matchedOn, 'english')
  assert.equal(result.score, 1)
})

test('an exact title from the wrong year is NO_MATCH, never a guess', () => {
  const result = matchCandidate({ title: 'Cowboy Bebop', year: 2005 }, candidate())
  assert.equal(result.confidence, 'NO_MATCH')
  assert.equal(result.score, 0)
  assert.match(result.reason, /years differ/)
})

test('a one-year difference is accepted but downgraded to YEAR_ADJUSTED', () => {
  // AniList seasons straddle calendar years (Winter 2017 includes Dec 2016),
  // so one year of slack is intentional. It is reported distinctly and scored
  // below an exact match so a caller demanding certainty can still refuse it.
  const result = matchCandidate({ title: 'Cowboy Bebop', year: 1999 }, candidate())
  assert.equal(result.confidence, 'YEAR_ADJUSTED')
  assert.ok(result.score < 1)
  assert.ok(result.score > 0)
})

test('a match with no supplied year is EXACT, not YEAR_ADJUSTED', () => {
  const result = matchCandidate({ title: 'Cowboy Bebop' }, candidate())
  assert.equal(result.confidence, 'EXACT')
  assert.equal(result.score, 1)
})

test('a published alternative title matches as ALIAS', () => {
  const result = matchCandidate({ title: 'Kowboj Bebop', year: 1998 }, candidate())
  assert.equal(result.confidence, 'ALIAS')
  assert.equal(result.matchedOn, 'synonym')
})

test('the native title form matches too', () => {
  const result = matchCandidate({ title: 'カウボーイビバップ', year: 1998 }, candidate())
  assert.equal(result.confidence, 'EXACT')
  assert.equal(result.matchedOn, 'native')
})

test('selectAnimeMatch returns NO_MATCH with score 0 when nothing qualifies', () => {
  const result = selectAnimeMatch({ title: 'Completely Different Show' }, [candidate()])
  assert.equal(result.confidence, 'NO_MATCH')
  assert.equal(result.score, 0)
  assert.equal(result.anilistId, 0)
  assert.equal(result.considered, 1)
})

test('selectAnimeMatch reports NO_MATCH for an empty candidate list', () => {
  const result = selectAnimeMatch({ title: 'Cowboy Bebop' }, [])
  assert.equal(result.confidence, 'NO_MATCH')
  assert.equal(result.considered, 0)
})

test('selectAnimeMatch breaks score ties deterministically by id', () => {
  const twins = [
    candidate({ anilistId: 900, titles: { english: 'Shared Title' } }),
    candidate({ anilistId: 42, titles: { english: 'Shared Title' } }),
    candidate({ anilistId: 700, titles: { english: 'Shared Title' } }),
  ]
  const first = selectAnimeMatch({ title: 'Shared Title' }, twins)
  const shuffled = selectAnimeMatch({ title: 'Shared Title' }, [twins[1], twins[2], twins[0]])
  assert.equal(first.anilistId, 42)
  assert.equal(shuffled.anilistId, 42)
})

test('selectAnimeMatch prefers the higher-confidence candidate', () => {
  const exact = candidate({ anilistId: 500, titles: { english: 'Exact Show' } })
  const alias = candidate({ anilistId: 10, synonyms: ['Exact Show'], titles: { english: 'Something Else' } })
  const result = selectAnimeMatch({ title: 'Exact Show' }, [alias, exact])
  assert.equal(result.anilistId, 500)
  assert.equal(result.confidence, 'EXACT')
})

// ---------------------------------------------------------------------------
// Episode identity — must never map an episode to a different episode
// ---------------------------------------------------------------------------

test('a season 1 episode inside the published count is VERIFIED', () => {
  const result = resolveEpisodeIdentity({
    mediaType: 'ANIME',
    format: 'TV',
    episodeCount: 26,
    seasonNumber: 1,
    episodeNumber: 5,
  })
  assert.equal(result.verdict, 'VERIFIED')
  assert.equal(result.absoluteEpisodeNumber, 5)
})

test('an episode above the published count is OUT_OF_RANGE, not clamped', () => {
  const result = resolveEpisodeIdentity({
    mediaType: 'ANIME',
    format: 'TV',
    episodeCount: 26,
    seasonNumber: 1,
    episodeNumber: 99,
  })
  assert.equal(result.verdict, 'OUT_OF_RANGE')
  assert.equal(result.absoluteEpisodeNumber, undefined)
  assert.match(result.reason, /exceeds the published count of 26/)
})

test('a missing episode count is COUNT_UNKNOWN, never assumed to be 12 or 26', () => {
  for (const episodeCount of [null, undefined, 0, -1]) {
    const result = resolveEpisodeIdentity({
      mediaType: 'ANIME',
      format: 'TV',
      episodeCount,
      seasonNumber: 1,
      episodeNumber: 12,
    })
    assert.equal(result.verdict, 'COUNT_UNKNOWN', `episodeCount=${String(episodeCount)}`)
    assert.equal(result.absoluteEpisodeNumber, undefined)
  }
})

test('season 2+ is SEASON_NOT_PUBLISHED because AniList has no season numbers', () => {
  const result = resolveEpisodeIdentity({
    mediaType: 'ANIME',
    format: 'TV',
    episodeCount: 50,
    seasonNumber: 2,
    episodeNumber: 3,
  })
  assert.equal(result.verdict, 'SEASON_NOT_PUBLISHED')
  assert.equal(result.absoluteEpisodeNumber, undefined)
  assert.match(result.reason, /SEQUEL\/PREQUEL/)
})

test('a manga entry is MANGA — chapters are never episodes', () => {
  const result = resolveEpisodeIdentity({
    mediaType: 'MANGA',
    format: 'MANGA',
    episodeCount: 100,
    seasonNumber: 1,
    episodeNumber: 1,
  })
  assert.equal(result.verdict, 'MANGA')
  assert.equal(result.absoluteEpisodeNumber, undefined)
})

test('a film format is NOT_A_SERIES', () => {
  const result = resolveEpisodeIdentity({
    mediaType: 'ANIME',
    format: 'MOVIE',
    episodeCount: 1,
    seasonNumber: 1,
    episodeNumber: 1,
  })
  assert.equal(result.verdict, 'NOT_A_SERIES')
})

test('zero, negative and fractional numbers are OUT_OF_RANGE', () => {
  for (const episodeNumber of [0, -3, 1.5, Number.NaN]) {
    const result = resolveEpisodeIdentity({
      mediaType: 'ANIME',
      format: 'TV',
      episodeCount: 26,
      seasonNumber: 1,
      episodeNumber,
    })
    assert.equal(result.verdict, 'OUT_OF_RANGE', `episodeNumber=${String(episodeNumber)}`)
  }
  const badSeason = resolveEpisodeIdentity({
    mediaType: 'ANIME',
    format: 'TV',
    episodeCount: 26,
    seasonNumber: 0,
    episodeNumber: 1,
  })
  assert.equal(badSeason.verdict, 'OUT_OF_RANGE')
})

test('the boundary episode equal to the count is accepted', () => {
  const result = resolveEpisodeIdentity({
    mediaType: 'ANIME',
    format: 'TV',
    episodeCount: 26,
    seasonNumber: 1,
    episodeNumber: 26,
  })
  assert.equal(result.verdict, 'VERIFIED')
  assert.equal(result.absoluteEpisodeNumber, 26)
})

// ---------------------------------------------------------------------------
// Normalization — absent data must stay absent
// ---------------------------------------------------------------------------

test('a missing adult flag defaults to adult so unknown never reads as safe', () => {
  const normalized = normalizeAnime({ id: 7, title: { romaji: 'Unknown' } })
  assert.equal(normalized.isAdult, true)

  const flagged = normalizeAnime({ id: 8, title: { romaji: 'Known' }, isAdult: false })
  assert.equal(flagged.isAdult, false)
})

test('episodeCount is only set when AniList actually published it', () => {
  assert.equal(normalizeAnime({ id: 1, episodes: 26 }).episodeCount, 26)
  assert.equal(normalizeAnime({ id: 1, episodes: null }).episodeCount, undefined)
  assert.equal(normalizeAnime({ id: 1 }).episodeCount, undefined)
  assert.equal(normalizeAnime({ id: 1, episodes: 0 }).episodeCount, undefined)
})

test('relations keep their type so a manga relation is never read as an anime', () => {
  const normalized = normalizeAnime({
    id: 1,
    relations: {
      edges: [
        { relationType: 'ADAPTATION', node: { id: 30173, type: 'MANGA', title: { romaji: 'Cowboy Bebop' } } },
        { relationType: 'SEQUEL', node: { id: 5, type: 'ANIME', title: { romaji: 'Sequel Show' } } },
        { relationType: null, node: null },
      ],
    },
  })
  assert.equal(normalized.relations.length, 2)
  assert.equal(normalized.relations[0].type, 'MANGA')
  assert.equal(normalized.relations[0].relationType, 'ADAPTATION')
  assert.equal(normalized.relations[1].type, 'ANIME')
})

test('characters, voice actors and staff are extracted with their roles', () => {
  const normalized = normalizeAnime({
    id: 1,
    characters: {
      edges: [
        {
          role: 'MAIN',
          node: { id: 1, name: { full: 'Spike Spiegel' } },
          voiceActors: [{ id: 95011, name: { full: 'Kouichi Yamadera' } }],
        },
        { role: 'MAIN', node: null },
        { role: 'SUPPORTING', node: { id: 2, name: null } },
      ],
    },
    staff: { edges: [{ role: 'Music', node: { id: 95508, name: { full: 'Youko Kanno' } } }] },
  })
  assert.equal(normalized.characters.length, 1)
  assert.equal(normalized.characters[0].name, 'Spike Spiegel')
  assert.equal(normalized.characters[0].voiceActor.name, 'Kouichi Yamadera')
  assert.equal(normalized.staff[0].role, 'Music')
})

test('streaming display titles stay separate from the authoritative episode count', () => {
  const normalized = normalizeAnime({
    id: 1,
    episodes: 26,
    streamingEpisodes: [{ title: 'Episode 1 - Asteroid Blues' }, { title: '   ' }, null],
  })
  assert.equal(normalized.episodeCount, 26)
  assert.deepEqual(normalized.streamingDisplayTitles, ['Episode 1 - Asteroid Blues'])
})

test('synonyms and all three title forms survive normalization', () => {
  const normalized = normalizeAnime({
    id: 1,
    title: { romaji: 'Shingeki no Kyojin', english: 'Attack on Titan', native: '進撃の巨人' },
    synonyms: ['AoT', ''],
  })
  assert.equal(normalized.titles.english, 'Attack on Titan')
  assert.equal(normalized.titles.native, '進撃の巨人')
  assert.deepEqual(normalized.titles.synonyms, ['AoT'])
})

// ---------------------------------------------------------------------------
// Client — public API, no credential, no token leakage
// ---------------------------------------------------------------------------

test('a public read needs no credential', async () => {
  const client = createAniListClient({
    fetchImpl: async () => jsonResponse({ data: { Media: { id: 1 } } }),
  })
  const data = await client.request('query { Media(id: 1) { id } }', { operation: 'Media' })
  assert.equal(data.Media.id, 1)
})

test('an access token travels only in the Authorization header, never the URL', async () => {
  const calls = []
  const client = createAniListClient({
    accessToken: 'anilist-secret-token',
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), headers: init.headers })
      return jsonResponse({ data: { ok: true } })
    },
  })
  await client.request('query { ok }', { operation: 'Ping' })
  assert.equal(calls[0].headers.Authorization, 'Bearer anilist-secret-token')
  assert.equal(calls[0].url.includes('anilist-secret-token'), false)
  assert.equal(new URL(calls[0].url).search, '')
})

test('the token never appears in an error message', async () => {
  const client = createAniListClient({
    accessToken: 'super-secret-token-value',
    fetchImpl: async () => jsonResponse({}, { status: 403 }),
  })
  await assert.rejects(() => client.request('query { x }', { operation: 'X' }), (error) => {
    assert.ok(error instanceof AniListApiError)
    assert.equal(error.status, 403)
    assert.equal(error.message.includes('super-secret-token-value'), false)
    assert.equal(error.message.includes('graphql.anilist.co'), false)
    return true
  })
})

test('a 429 is retried using the documented Retry-After header', async () => {
  let calls = 0
  const waits = []
  const client = createAniListClient({
    sleepImpl: async (ms) => {
      waits.push(ms)
    },
    fetchImpl: async () => {
      calls += 1
      if (calls === 1) {
        return jsonResponse({ errors: [{ message: 'Too Many Requests.', status: 429 }] }, {
          status: 429,
          headers: { 'retry-after': '30' },
        })
      }
      return jsonResponse({ data: { Media: { id: 1 } } })
    },
  })
  const data = await client.request('query { Media(id: 1) { id } }', { operation: 'Media' })
  assert.equal(calls, 2)
  assert.equal(data.Media.id, 1)
  assert.equal(waits[0], 30000)
})

test('the retry budget is honoured and the last 429 is surfaced', async () => {
  let calls = 0
  const client = createAniListClient({
    maxRetries: 1,
    sleepImpl: noSleep,
    fetchImpl: async () => {
      calls += 1
      return jsonResponse({}, { status: 429, headers: { 'retry-after': '1' } })
    },
  })
  await assert.rejects(() => client.request('query { x }', { operation: 'X' }), (error) => {
    assert.ok(error instanceof AniListApiError)
    assert.equal(error.status, 429)
    return true
  })
  assert.equal(calls, 2)
})

test('a 4xx other than 429 is not retried', async () => {
  let calls = 0
  const client = createAniListClient({
    sleepImpl: noSleep,
    fetchImpl: async () => {
      calls += 1
      return jsonResponse({}, { status: 400 })
    },
  })
  await assert.rejects(() => client.request('query { x }', { operation: 'X' }))
  assert.equal(calls, 1)
})

test('a GraphQL error with no data throws instead of reading as empty data', async () => {
  const client = createAniListClient({
    sleepImpl: noSleep,
    fetchImpl: async () => jsonResponse({ data: null, errors: [{ message: 'Not Found.', status: 404 }] }),
  })
  await assert.rejects(() => client.request('query { x }', { operation: 'X' }), (error) => {
    assert.ok(error instanceof AniListApiError)
    assert.equal(error.status, 404)
    return true
  })
})

test('a partial response (data + errors) is rejected, never published as complete', async () => {
  const client = createAniListClient({
    sleepImpl: noSleep,
    fetchImpl: async () =>
      jsonResponse({ data: { Media: { id: 1 } }, errors: [{ message: 'Something went wrong', status: 500 }] }),
  })
  await assert.rejects(() => client.request('query { x }', { operation: 'X' }), /partial response/)
})

test('an absent data field throws rather than returning undefined', async () => {
  const client = createAniListClient({
    sleepImpl: noSleep,
    fetchImpl: async () => jsonResponse({}),
  })
  await assert.rejects(() => client.request('query { x }', { operation: 'X' }), /no data/)
})

test('a network failure is retried and then surfaced', async () => {
  let calls = 0
  const client = createAniListClient({
    maxRetries: 1,
    sleepImpl: noSleep,
    fetchImpl: async () => {
      calls += 1
      throw new TypeError('fetch failed')
    },
  })
  await assert.rejects(() => client.request('query { x }', { operation: 'X' }))
  assert.equal(calls, 2)
})

test('an abort is not retried', async () => {
  let calls = 0
  const client = createAniListClient({
    sleepImpl: noSleep,
    fetchImpl: async () => {
      calls += 1
      throw new DOMException('aborted', 'AbortError')
    },
  })
  await assert.rejects(() => client.request('query { x }', { operation: 'X' }), (error) => error.name === 'AbortError')
  assert.equal(calls, 1)
})

test('rateLimitWaitMs prefers Retry-After, then X-RateLimit-Reset, else 0', () => {
  assert.equal(rateLimitWaitMs(new Headers({ 'retry-after': '30' })), 30000)
  assert.equal(rateLimitWaitMs(new Headers({ 'x-ratelimit-reset': '2000' }), 1000), 1000000)
  assert.equal(rateLimitWaitMs(new Headers()), 0)
  // A reset timestamp already in the past must not schedule a negative wait.
  assert.equal(rateLimitWaitMs(new Headers({ 'x-ratelimit-reset': '500' }), 1000), 0)
})

test('an unsafe operation label is replaced before it reaches diagnostics', async () => {
  const client = createAniListClient({
    fetchImpl: async () => jsonResponse({}, { status: 500 }),
    sleepImpl: noSleep,
    maxRetries: 0,
  })
  await assert.rejects(() => client.request('query { x }', { operation: 'https://evil.example/steal?token=x' }), (error) => {
    assert.equal(error.operation, 'graphql')
    return true
  })
})
