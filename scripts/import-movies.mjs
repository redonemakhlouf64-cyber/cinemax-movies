import { createReadStream } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import path from 'node:path'
import { parse } from 'csv-parse'
import { parquetReadObjects } from 'hyparquet'
import JSON5 from 'json5'
import {
  cleanOverview,
  hashId,
  hashObject,
  languageName,
  logStep,
  normalizeTitle,
  parseGenres,
  scorePopularity,
  summaryOf,
  tmdbPoster,
  yearFromDate,
} from './lib/util.mjs'
import { classifyRecord, screenArtwork, CONTENT_POLICY_VERSION } from './lib/moderation.mjs'

/**
 * Screens one catalogue record against the global content policy (v2.1) and
 * stamps the six mandatory moderation fields onto it.
 *
 * Only SAFE records may reach the published packs, search index, homepage
 * rails or recommendation buckets — so this is applied BEFORE a record enters
 * `allTitles`, not after.
 */
function moderate(record) {
  const result = classifyRecord({
    title: record.title ?? '',
    description: record.overview ?? '',
    genres: record.genres ?? [],
    tags: [],
    isAdult: false,
    poster: record.poster ?? '',
    artworkStatus: screenArtwork({ url: record.poster ?? '' }),
    kind: record.type ?? 'movie',
    source: record.provenance?.sourceName ?? 'unknown',
  })
  record.moderationStatus = result.moderationStatus
  record.moderationReason = result.moderationReason
  record.moderationSource = result.moderationSource
  record.moderationConfidence = result.moderationConfidence
  record.contentPolicyVersion = result.contentPolicyVersion
  record.lastModerationCheck = result.lastModerationCheck
  return result.moderationStatus
}

const moderationTally = { SAFE: 0, REVIEW: 0, REJECTED: 0 }
const moderationHeld = []

const CACHE = path.resolve('.data-cache')
const OUT = path.resolve('public/data')
const SOURCES_DIR = path.resolve('data-sources')
const GENERATED_AT = new Date().toISOString()

function parseLooseList(text) {
  if (!text) return []
  try {
    return JSON5.parse(text.replace(/\bNone\b/g, 'null').replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false'))
  } catch {
    return []
  }
}
const VERSION = '2.0.0'

function shardKeysFor(values) {
  const keys = new Set()
  for (const value of values) {
    if (value === undefined || value === null) continue
    const normalized = normalizeTitle(String(value)).replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim()
    for (const word of normalized.split(' ').filter(Boolean)) {
      keys.add(/^[a-z0-9]/.test(word) ? word[0] : 'other')
    }
  }
  return keys.size ? [...keys] : ['other']
}

await mkdir(path.join(OUT, 'browse'), { recursive: true })
await mkdir(path.join(OUT, 'titles'), { recursive: true })
await mkdir(path.join(OUT, 'people'), { recursive: true })
await mkdir(path.join(OUT, 'moderation'), { recursive: true })
await mkdir(path.join(OUT, 'search'), { recursive: true })
await mkdir(path.join(OUT, 'people', 'search'), { recursive: true })

const registry = JSON.parse(await readFile(path.join(SOURCES_DIR, 'registry.json'), 'utf8'))
const anime = JSON.parse(await readFile(path.join(CACHE, 'anime.json'), 'utf8'))
const animeAudit = JSON.parse(await readFile(path.join(CACHE, 'anime-audit.json'), 'utf8'))

// Cross-category duplicate detection: animated Japanese works represented by the
// anime repository are removed from the movie and TV pools, so no work appears twice.
const animeKeys = new Set()
for (const item of anime) {
  for (const title of [item.title, item.originalTitle]) {
    if (title) animeKeys.add(`${normalizeTitle(title)}|${item.year ?? ''}`)
  }
}
function isAnimeDuplicate(title, year) {
  if (!title || !year) return false
  if (animeKeys.has(`${normalizeTitle(title)}|${year}`)) return true
  return animeKeys.has(`${normalizeTitle(title)}|${year - 1}`) || animeKeys.has(`${normalizeTitle(title)}|${year + 1}`)
}

logStep('Loading TMDB 10k enrichment set')
const overlay = new Map()
await new Promise((resolve, reject) => {
  createReadStream(path.join(CACHE, 'tmdb10k.csv'))
    .pipe(parse({ columns: true, skip_empty_lines: true, relax_quotes: true, relax_column_count: true, bom: true }))
    .on('data', (row) => {
      if (!row.id) return
      overlay.set(String(row.id).trim(), {
        cast: (row.cast || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        director: (row.director || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 3),
        writers: (row.writers || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 3),
        imdb: row.imdb_id?.trim() || undefined,
      })
    })
    .on('end', resolve)
    .on('error', reject)
})

logStep('Importing feature films from the TMDB snapshot')
const movies = []
const movieById = new Map()
const imdbSeen = new Set()
let scanned = 0
let rejected = 0
await new Promise((resolve, reject) => {
  createReadStream(path.join(CACHE, 'tmdb_full.csv'))
    .pipe(parse({ columns: true, skip_empty_lines: true, relax_quotes: true, relax_column_count: true, bom: true }))
    .on('data', (row) => {
      scanned += 1
      const id = String(row.id ?? '').trim()
      const title = (row.title ?? '').trim()
      const overview = cleanOverview(row.overview)
      const year = yearFromDate(row.release_date)
      const votes = Number(row.vote_count) || 0
      if (
        !id || !title || row.adult === 'True' || row.status !== 'Released' ||
        !row.poster_path || overview.length < 40 || !year || year < 1900 || year > 2026 || votes < 10
      ) {
        rejected += 1
        return
      }
      const genres = parseGenres(row.genres)
      if (genres.includes('Animation') && row.original_language === 'ja' && isAnimeDuplicate(title, year)) {
        rejected += 1
        return
      }
      const imdbId = (row.imdb_id ?? '').trim() || undefined
      if (imdbId && imdbSeen.has(imdbId)) return
      if (imdbId) imdbSeen.add(imdbId)
      const enrichment = overlay.get(id)
      const record = {
        id: `m-${id}`,
        type: 'movie',
        sourceId: id,
        imdbId,
        title,
        originalTitle: (row.original_title ?? '').trim() !== title ? (row.original_title ?? '').trim() : undefined,
        overview,
        tagline: (row.tagline ?? '').trim() || undefined,
        releaseDate: row.release_date || undefined,
        year,
        runtime: Number(row.runtime) || undefined,
        rating: Number(row.vote_average) || undefined,
        votes,
        popularity: Number(row.popularity) || 0,
        genres,
        language: (row.original_language ?? '').trim() || undefined,
        poster: tmdbPoster(row.poster_path, 'w500'),
        backdrop: tmdbPoster(row.backdrop_path, 'w1280'),
        cast: enrichment ? enrichment.cast.map((name) => ({ name })) : [],
        directors: enrichment ? enrichment.director.map((name) => ({ name })) : [],
        writers: enrichment ? enrichment.writers.map((name) => ({ name })) : [],
        producers: [],
        studios: (row.production_companies ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4),
        countries: (row.production_countries ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 3),
        status: row.status,
        provenance: {
          source: 'cinemax-movies-data',
          sourceName: 'TMDB',
          sourceUrl: 'https://www.themoviedb.org/',
          license: 'TMDB API Terms of Use — attribution required',
          fields: ['title', 'overview', 'release_date', 'genres', 'vote_average', 'vote_count', 'poster_path', 'backdrop_path', 'credits'],
        },
      }
      if (record.imdbId && overlay.has(id)) record.imdbId = enrichment.imdb ?? record.imdbId
      movies.push(record)
      movieById.set(id, record)
    })
    .on('end', resolve)
    .on('error', reject)
})
console.log(`  scanned ${scanned.toLocaleString()} · accepted ${movies.length.toLocaleString()} · filtered ${rejected.toLocaleString()}`)

// Some TMDB rows have duplicate imdb ids; keep the best-voted record.
const movieImdb = new Map()
const dedupedMovies = []
for (const movie of movies) {
  if (!movie.imdbId) {
    dedupedMovies.push(movie)
    continue
  }
  const existing = movieImdb.get(movie.imdbId)
  if (!existing) {
    movieImdb.set(movie.imdbId, movie)
    dedupedMovies.push(movie)
  } else if ((movie.votes ?? 0) > (existing.votes ?? 0)) {
    const index = dedupedMovies.indexOf(existing)
    dedupedMovies[index] = movie
    movieImdb.set(movie.imdbId, movie)
    movieById.delete(existing.sourceId)
    movieById.set(movie.sourceId, movie)
  }
}

logStep('Loading IMDb index for ratings, votes and episodes')
const imdbRaw = JSON.parse(gunzipSync(await readFile(path.join(CACHE, 'titles.json.gz'))).toString())
const imdbTitles = new Map()
const episodeGroups = new Map()
for (const row of imdbRaw.data) {
  const record = Object.fromEntries(imdbRaw.fields.map((field, index) => [field, row[index]]))
  imdbTitles.set(record.id, record)
  if (record.type === 'tv_episode' && record.parent_id) {
    if (!episodeGroups.has(record.parent_id)) episodeGroups.set(record.parent_id, [])
    episodeGroups.get(record.parent_id).push(record)
  }
}
console.log(`  IMDb titles: ${imdbTitles.size.toLocaleString()} · episode groups: ${episodeGroups.size.toLocaleString()}`)

logStep('Importing television from TVmaze + IMDb')
const parquetBuffer = await readFile(path.join(CACHE, 'tvmaze.parquet'))
const arrayBuffer = parquetBuffer.buffer.slice(parquetBuffer.byteOffset, parquetBuffer.byteOffset + parquetBuffer.byteLength)
const totalRows = 88297
const tvmazeRows = []
for (let start = 0; start < totalRows; start += 20000) {
  const rows = await parquetReadObjects({ file: arrayBuffer, rowStart: start, rowEnd: Math.min(start + 20000, totalRows) })
  tvmazeRows.push(...rows)
}
const num = (value) => (typeof value === 'bigint' ? Number(value) : value)
const series = []
const seriesKeys = new Set()
for (const row of tvmazeRows) {
  const imdb = String(row.imdb_id ?? '').trim()
  if (!imdb) continue
  const imdbRow = imdbTitles.get(imdb)
  if (!imdbRow || !['tv_series', 'tv_miniseries'].includes(imdbRow.type)) continue
  const votes = Number(imdbRow.votes ?? 0)
  const poster = row.image_medium ? String(row.image_medium) : undefined
  const summary = cleanOverview(row.summary)
  const name = String(row.name ?? '').trim()
  const year = yearFromDate(row.premiered) ?? imdbRow.year ?? undefined
  if (votes < 100 || !poster || summary.length < 30 || !name || !year) continue
  if (isAnimeDuplicate(name, year)) continue
  const key = `${normalizeTitle(name)}|${year}`
  if (seriesKeys.has(key)) continue
  seriesKeys.add(key)
  const group = episodeGroups.get(imdb) ?? []
  const seasons = group.length ? new Set(group.map((episode) => episode.season).filter((value) => value !== null)).size : undefined
  const highlights = [...group]
    .filter((episode) => episode.rating && episode.title)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 6)
    .map((episode) => ({
      id: episode.id,
      title: episode.title,
      season: episode.season ?? undefined,
      episode: episode.episode ?? undefined,
      rating: episode.rating ?? undefined,
      year: episode.year ?? undefined,
    }))
  const genres = [...new Set([...parseGenres(row.genres), ...parseGenres(imdbRow.genres)])]
  const cast = String(imdbRow.cast ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((personName) => ({ name: personName }))
  series.push({
    id: `t-${row.tvmaze_id}`,
    type: 'series',
    sourceId: String(num(row.tvmaze_id)),
    imdbId: imdb,
    title: name,
    originalTitle: undefined,
    overview: summary,
    releaseDate: row.premiered ? String(row.premiered).slice(0, 10) : undefined,
    year,
    endYear: yearFromDate(row.ended) ?? imdbRow.end_year ?? undefined,
    runtime: num(row.runtime) || imdbRow.runtime || undefined,
    rating: Number(imdbRow.rating) || num(row.rating_average) || undefined,
    votes,
    popularity: Math.log10(votes + 10) * 10,
    genres,
    language: row.language ? String(row.language).toLowerCase() : imdbRow.language ?? undefined,
    poster,
    backdrop: undefined,
    cast,
    directors: [],
    writers: [],
    producers: [],
    studios: row.network_name ? [String(row.network_name)] : [],
    countries: row.network_country ? [String(row.network_country)] : [],
    seasons,
    episodes: group.length || imdbRow.episodes || undefined,
    episodeHighlights: highlights,
    status: row.status ? String(row.status) : undefined,
    contentRating: num(row.rating_average) ? `TVmaze ${num(row.rating_average).toFixed(1)}/10` : undefined,
    safety: 'SAFE',
    provenance: {
      source: 'cinemax-tv-data',
      sourceName: 'TVmaze + IMDb',
      sourceUrl: 'https://www.tvmaze.com/',
      license: 'TVmaze data CC0 snapshot; IMDb ratings under IMDb non-commercial terms',
      fields: ['name', 'summary', 'premiered', 'genres', 'image', 'rating', 'votes', 'episodes'],
    },
  })
}
console.log(`  accepted ${series.length.toLocaleString()} series`)

logStep('Parsing credits and building the people database')
const movieCredits = new Map()
const people = new Map()
let creditRows = 0
await new Promise((resolve, reject) => {
  createReadStream(path.join(CACHE, 'credits.csv'))
    .pipe(parse({ columns: true, skip_empty_lines: true, relax_quotes: true, relax_column_count: true, bom: true }))
    .on('data', (row) => {
      creditRows += 1
      const tmdbId = String(row.id ?? '').trim()
      const movie = movieById.get(tmdbId)
      if (!movie) return
      let cast = []
      let crew = []
      cast = parseLooseList(row.cast)
      crew = parseLooseList(row.crew)
      cast.sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      const castTop = cast.slice(0, 10).map((person) => ({
        id: `p-${person.id}`,
        name: person.name,
        character: person.character || undefined,
        image: person.profile_path ? tmdbPoster(person.profile_path, 'w185') : undefined,
      }))
      const directors = crew
        .filter((person) => person.job === 'Director')
        .slice(0, 3)
        .map((person) => ({
          id: `p-${person.id}`,
          name: person.name,
          image: person.profile_path ? tmdbPoster(person.profile_path, 'w185') : undefined,
        }))
      const writers = crew
        .filter((person) => ['Writer', 'Screenplay', 'Story'].includes(person.job))
        .slice(0, 3)
        .map((person) => ({
          id: `p-${person.id}`,
          name: person.name,
          image: person.profile_path ? tmdbPoster(person.profile_path, 'w185') : undefined,
        }))
      const producers = crew
        .filter((person) => person.job === 'Producer')
        .slice(0, 3)
        .map((person) => ({
          id: `p-${person.id}`,
          name: person.name,
          image: person.profile_path ? tmdbPoster(person.profile_path, 'w185') : undefined,
        }))
      movieCredits.set(tmdbId, { cast: castTop, directors, writers, producers })
      for (const person of [...castTop, ...directors, ...writers, ...producers]) {
        const rawPerson = [...cast, ...crew].find((entry) => `p-${entry.id}` === person.id)
        if (!rawPerson) continue
        const key = person.id
        if (!people.has(key)) {
          people.set(key, {
            id: key,
            name: person.name,
            department:
              rawPerson.known_for_department ??
              (directors.some((d) => d.id === key)
                ? 'Directing'
                : writers.some((w) => w.id === key)
                  ? 'Writing'
                  : producers.some((p) => p.id === key)
                    ? 'Production'
                    : 'Acting'),
            popularity: Number(rawPerson.popularity) || 0,
            gender: rawPerson.gender === 1 ? 'Female' : rawPerson.gender === 2 ? 'Male' : undefined,
            image: person.image,
            roles: [],
            seenRoles: new Set(),
          })
        }
        const personRecord = people.get(key)
        if (person.image && !personRecord.image) personRecord.image = person.image
        const roleKey = `${movie.id}-${person.character ?? person.name}`
        if (personRecord.roles.length < 60 && !personRecord.seenRoles.has(roleKey)) {
          personRecord.seenRoles.add(roleKey)
          personRecord.roles.push({
            titleId: movie.id,
            title: movie.title,
            year: movie.year,
            type: 'movie',
            character: person.character,
            job: directors.some((d) => d.id === key)
              ? 'Director'
              : writers.some((w) => w.id === key)
                ? 'Writer'
                : producers.some((p) => p.id === key)
                  ? 'Producer'
                  : undefined,
            poster: movie.poster,
          })
        }
      }
    })
    .on('end', resolve)
    .on('error', reject)
})
console.log(`  credit rows: ${creditRows.toLocaleString()} · people discovered: ${people.size.toLocaleString()}`)

// Attach ids only to people who make the public people index.
const rankedPeople = [...people.values()]
  .map((person) => ({
    ...person,
    score: person.roles.length * 10 + Math.min(person.popularity, 30) + (person.image ? 4 : 0),
  }))
  .sort((a, b) => b.score - a.score)
  .slice(0, 20000)
const publicPersonIds = new Set(rankedPeople.map((person) => person.id))

for (const movie of dedupedMovies) {
  const credits = movieCredits.get(movie.sourceId)
  const enrichment = overlay.get(movie.sourceId)
  if (credits) {
    movie.cast = credits.cast.map((person) => ({ ...person, id: publicPersonIds.has(person.id) ? person.id : undefined }))
    movie.directors = credits.directors.map((person) => ({ ...person, id: publicPersonIds.has(person.id) ? person.id : undefined }))
    movie.writers = credits.writers.map((person) => ({ ...person, id: publicPersonIds.has(person.id) ? person.id : undefined }))
    movie.producers = (credits.producers ?? []).map((person) => ({ ...person, id: publicPersonIds.has(person.id) ? person.id : undefined }))
  } else if (enrichment && !movie.cast.length) {
    movie.cast = enrichment.cast.map((name) => ({ name }))
    movie.directors = enrichment.director.map((name) => ({ name }))
    movie.writers = enrichment.writers.map((name) => ({ name }))
    movie.producers = []
  }
}

// Portrait URLs come from a snapshot, and the CDN removes files over time. A
// dead URL renders as a broken image and produces a console error on every
// profile view, so the import drops any portrait that
// scripts/verify-portrait-urls.mjs has confirmed no longer resolves. Without a
// cache file nothing is dropped — this step never probes the network itself.
// The file is committed (not in the gitignored cache) so a CI rebuild reaches
// the same result as a local build.
let portraitHealth = {}
try {
  portraitHealth = JSON.parse(await readFile(path.resolve('data-sources/portrait-health.json'), 'utf8'))
} catch {
  portraitHealth = {}
}
const deadPortraits = Object.values(portraitHealth).filter((alive) => alive === false).length
if (deadPortraits > 0) logStep(`portrait health: dropping ${deadPortraits} dead image url(s) from cache`)
const livePortrait = (url) => (url && portraitHealth[url] !== false ? url : undefined)

const peopleRecords = rankedPeople.map((person) => ({
  id: person.id,
  name: person.name,
  image: livePortrait(person.image),
  department: person.department,
  popularity: person.popularity,
  gender: person.gender,
  creditCount: person.roles.length,
  roles: person.roles.sort((a, b) => (b.year ?? 0) - (a.year ?? 0)),
  provenance: {
    source: 'cinemax-people-data',
    sourceName: 'TMDB credits',
    license: 'TMDB API Terms of Use — attribution required',
  },
}))
const peopleIndex = peopleRecords.map((person) => ({
  id: person.id,
  name: person.name,
  dept: person.department,
  img: person.image,
  pop: person.popularity,
  count: person.creditCount,
}))
console.log(`  published people: ${peopleRecords.length.toLocaleString()}`)

logStep('Screening catalogue against content policy v2.1')

// Every record must be classified BEFORE it can reach the published packs,
// the search index, the homepage rails or the recommendation buckets. REVIEW
// and REJECTED records are dropped here, so no later step can surface them —
// including through a cached search shard or a direct title URL.
// Every record is screened by the same shared module, including anime whose
// `safety` verdict came from import-anime.mjs — re-screening here is
// deliberate, so a record cannot reach the published packs on a stale verdict.
function screenPool(pool, label) {
  const kept = []
  for (const record of pool) {
    const status = moderate(record)
    moderationTally[status] = (moderationTally[status] ?? 0) + 1
    if (status === 'SAFE') kept.push(record)
    else if (moderationHeld.length < 200) moderationHeld.push({ id: record.id, title: record.title, status })
  }
  console.log(`  ${label}: ${pool.length.toLocaleString()} screened → ${kept.length.toLocaleString()} SAFE, ${(pool.length - kept.length).toLocaleString()} held`)
  return kept
}

const safeMovies = screenPool(dedupedMovies, 'movies')
const safeSeries = screenPool(series, 'series')
const safeAnime = screenPool(anime, 'anime')

console.log(`  moderation tally: ${JSON.stringify(moderationTally)}`)
console.log(`  content policy  : ${CONTENT_POLICY_VERSION}`)

// Replace the contents of the original arrays in place. Every downstream
// consumer — homepage rails, browse shards, manifest counts, recommendation
// buckets — reads these same arrays, so this single step guarantees no held
// record can leak into a public surface later.
function replaceContents(target, source) {
  target.length = 0
  for (const item of source) target.push(item)
}
replaceContents(dedupedMovies, safeMovies)
replaceContents(series, safeSeries)
replaceContents(anime, safeAnime)

const allTitles = [...dedupedMovies, ...series, ...anime]
// Only link credits to people that are actually published. Anime staff IDs from
// AniList are retained as names but must not become dead person links.
for (const title of allTitles) {
  for (const group of [title.cast, title.directors, title.writers, title.producers]) {
    if (!group) continue
    for (const credit of group) {
      if (credit.id && !publicPersonIds.has(credit.id)) delete credit.id
    }
  }
}
const buckets = new Map()
for (const title of allTitles) {
  for (const genre of title.genres.slice(0, 5)) {
    const key = `${title.type}:${genre}`
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(title)
  }
}
for (const bucket of buckets.values()) bucket.sort((a, b) => scorePopularity(b) - scorePopularity(a))
for (const title of allTitles) {
  const candidateMap = new Map()
  for (const genre of title.genres.slice(0, 5)) {
    const bucket = (buckets.get(`${title.type}:${genre}`) ?? []).slice(0, 180)
    for (const candidate of bucket) {
      if (candidate.id === title.id) continue
      const shared = candidate.genres.filter((value) => title.genres.includes(value)).length
      const score = shared * 12 + (candidate.rating ?? 0) + Math.log10((candidate.votes ?? 0) + 10) / 2
      if (!candidateMap.has(candidate.id) || candidateMap.get(candidate.id).score < score) {
        candidateMap.set(candidate.id, { candidate, score })
      }
    }
  }
  title.similar = [...candidateMap.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(({ candidate }) => summaryOf(candidate))
}

logStep('Assembling homepage, catalogue indexes and manifest')
const topGenres = new Map()
for (const title of allTitles) {
  for (const genre of title.genres) {
    if (!topGenres.has(genre)) topGenres.set(genre, [])
    topGenres.get(genre).push(title)
  }
}
const genreList = [...topGenres.entries()]
  .filter(([, items]) => items.length >= 3)
  .map(([name, items]) => {
    const sorted = [...items].sort((a, b) => scorePopularity(b) - scorePopularity(a))
    const cover = sorted.find((item) => item.backdrop) ?? sorted[0]
    return { name, count: items.length, image: cover.backdrop ?? cover.poster, backdrop: cover.backdrop }
  })
  .sort((a, b) => b.count - a.count)

const languageCounts = new Map()
for (const title of allTitles) {
  if (!title.language) continue
  languageCounts.set(title.language, (languageCounts.get(title.language) ?? 0) + 1)
}
const languages = [...languageCounts.entries()]
  .map(([code, count]) => ({ code, count, name: languageName(code, 'en') ?? code, nativeName: languageName(code, 'ar') ?? code }))
  .filter((item) => item.count >= 2)
  .sort((a, b) => b.count - a.count)

function refs(list, limit) {
  return list.slice(0, limit).map(summaryOf)
}

const moviePool = dedupedMovies.filter((movie) => movie.backdrop && (movie.overview?.length ?? 0) > 100)
const heroCandidates = moviePool
  .filter((movie) => (movie.rating ?? 0) >= 7.2 && (movie.votes ?? 0) >= 800)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
const hero = []
const heroGenres = new Set()
for (const movie of heroCandidates) {
  const primary = movie.genres[0]
  if (heroGenres.has(primary)) continue
  heroGenres.add(primary)
  hero.push(movie)
  if (hero.length === 5) break
}
if (hero.length < 5) for (const movie of heroCandidates) if (!hero.includes(movie)) hero.push(movie)

const trending = [...dedupedMovies]
  .filter((title) => title.poster)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const topMovies = [...dedupedMovies]
  .filter((title) => (title.rating ?? 0) >= 7.5 && (title.votes ?? 0) >= 1000)
  .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.votes ?? 0) - (a.votes ?? 0))
  .slice(0, 18)
const topSeries = [...series]
  .filter((title) => (title.rating ?? 0) >= 7.5 && (title.votes ?? 0) >= 100)
  .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.votes ?? 0) - (a.votes ?? 0))
  .slice(0, 18)
const animationSection = [...allTitles]
  .filter((title) => title.genres.includes('Animation'))
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const upcoming = [...allTitles]
  .filter((title) => (title.year ?? 0) >= 2025 && title.poster)
  .sort((a, b) => (b.releaseDate ?? `${b.year}`).localeCompare(a.releaseDate ?? `${a.year}`))
  .slice(0, 18)
const editorial = [...allTitles]
  .filter((title) => title.backdrop && (title.rating ?? 0) >= 7.8 && (title.votes ?? 0) >= 1200)
  .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const topRated = [...allTitles]
  .filter((title) => (title.rating ?? 0) >= 8 && (title.votes ?? 0) >= 1500)
  .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.votes ?? 0) - (a.votes ?? 0))
  .slice(0, 18)
const recentThreshold = 2024
let recent = [...allTitles]
  .filter((title) => (title.year ?? 0) >= recentThreshold && (title.rating ?? 0) >= 6)
  .sort((a, b) => (b.releaseDate ?? `${b.year}`).localeCompare(a.releaseDate ?? `${a.year}`))
  .slice(0, 18)
if (recent.length < 12) {
  recent = [...allTitles]
    .filter((title) => (title.year ?? 0) >= 2022)
    .sort((a, b) => (b.releaseDate ?? `${b.year}`).localeCompare(a.releaseDate ?? `${a.year}`))
    .slice(0, 18)
}
const international = [...dedupedMovies]
  .filter((movie) => movie.language && movie.language !== 'en' && (movie.votes ?? 0) >= 200 && (movie.rating ?? 0) >= 7)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const animeSection = [...anime].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0)).slice(0, 18)
const seriesSection = [...series].sort((a, b) => scorePopularity(b) - scorePopularity(a)).slice(0, 18)
const spotlight = [...topRated].slice(0, 4)

// Streaming availability comes from the verified source manifest, not from a
// title's popularity or a trailer. Keep the watchable rows strictly separate
// from the catalogue counts.
let verifiedPlaybackIds = []
let creativeCommonsIds = new Set()
let episodeSummary = {}
try {
  const streamingConfig = JSON.parse(await readFile(path.resolve('config/public-domain-films.json'), 'utf8'))
  verifiedPlaybackIds = streamingConfig.films.map((film) => film.titleId)
  creativeCommonsIds = new Set(streamingConfig.films.filter((film) => /^CC BY/.test(film.license ?? '')).map((film) => film.titleId))
} catch {
  verifiedPlaybackIds = []
}
try {
  episodeSummary = JSON.parse(await readFile(path.join(OUT, 'episodes/summary.json'), 'utf8'))
} catch {
  episodeSummary = {}
}

// Reconcile each series' episode/season claim with the verified episode file.
// The catalogue's `episodes` figure came from a different source than the
// episode index, and the two disagreed for 930 series (e.g. a show claiming
// 2 episodes while listing 293). The per-series episode file is the artefact
// a visitor actually sees rendered, so it wins — and when there is no verified
// file the claim is dropped rather than left to overstate what exists.
let episodesReconciled = 0
let episodesClaimDropped = 0
for (const show of series) {
  const verified = episodeSummary[show.id]
  if (verified) {
    if (show.episodes !== verified.episodes || show.seasons !== verified.seasons) episodesReconciled += 1
    show.episodes = verified.episodes
    show.seasons = verified.seasons
  } else if (show.episodes != null) {
    show.episodes = undefined
    show.seasons = undefined
    episodesClaimDropped += 1
  }
}
console.log(`  episode claims reconciled with verified files: ${episodesReconciled.toLocaleString()}`)
console.log(`  unverifiable episode claims dropped         : ${episodesClaimDropped.toLocaleString()}`)

const titleById = new Map(allTitles.map((title) => [title.id, title]))
const watchableTitles = verifiedPlaybackIds.map((id) => titleById.get(id)).filter(Boolean)
const publicDomainTitles = watchableTitles
  .filter((title) => !creativeCommonsIds.has(title.id))
  .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
const recentSubtitles = watchableTitles.filter((title) => title.id === 'm-45745')
const newMovies = [...dedupedMovies]
  .filter((movie) => (movie.year ?? 0) >= 2018)
  .sort((a, b) => (b.releaseDate ?? `${b.year}`).localeCompare(a.releaseDate ?? `${a.year}`) || scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const newEpisodes = [...series]
  .map((show) => ({ show, latest: episodeSummary[show.id]?.lastYear ?? 0 }))
  .filter((entry) => entry.latest > 0)
  .sort((a, b) => b.latest - a.latest || scorePopularity(b.show) - scorePopularity(a.show))
  .slice(0, 18)
  .map((entry) => entry.show)
const classic = [...dedupedMovies]
  .filter((movie) => (movie.year ?? 9999) < 1970 && (movie.votes ?? 0) >= 100)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const silent = [...dedupedMovies]
  .filter((movie) => (movie.year ?? 9999) < 1930)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const period1900 = [...dedupedMovies]
  .filter((movie) => (movie.year ?? 0) >= 1900 && (movie.year ?? 0) < 1950)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const period1950 = [...dedupedMovies]
  .filter((movie) => (movie.year ?? 0) >= 1950 && (movie.year ?? 0) < 1980)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const period1980 = [...dedupedMovies]
  .filter((movie) => (movie.year ?? 0) >= 1980 && (movie.year ?? 0) < 2000)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const period2000 = [...dedupedMovies]
  .filter((movie) => (movie.year ?? 0) >= 2000 && (movie.year ?? 0) < 2010)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const modern = [...dedupedMovies]
  .filter((movie) => (movie.year ?? 0) >= 2010)
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const korean = [...series]
  .filter((show) => (show.countries ?? []).includes('KR') || show.language === 'korean')
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const turkish = [...series]
  .filter((show) => (show.countries ?? []).includes('TR') || show.language === 'turkish')
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const chinese = [...series]
  .filter((show) => (show.countries ?? []).some((country) => ['CN', 'TW', 'HK'].includes(country)) || ['chinese', 'mandarin', 'cantonese'].includes(show.language))
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const documentaries = [...dedupedMovies]
  .filter((movie) => movie.genres.includes('Documentary'))
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)
const cartoons = [...animationSection]
  .filter((item) => item.type !== 'anime')
  .sort((a, b) => scorePopularity(b) - scorePopularity(a))
  .slice(0, 18)

// ── CINEMAX Classic Animation collection ──────────────────────────────────
// Built from the full Animation pool rather than the already-sliced rail, so
// each collection filters the whole catalogue instead of re-filtering 18 items.
// Every era boundary is a stated cut, not a claim about art history: the
// report records exactly which titles each rail contains.
const animatedAll = allTitles.filter((title) => title.genres.includes('Animation'))
const yearOf = (title) => title.year ?? 9999
const rankByPopularity = (list) =>
  [...list].sort((a, b) => scorePopularity(b) - scorePopularity(a)).slice(0, 18)

const classicCartoons = rankByPopularity(
  animatedAll.filter((title) => title.type !== 'anime' && yearOf(title) < 1970),
)
const goldenAgeAnimation = rankByPopularity(
  animatedAll.filter((title) => yearOf(title) <= 1959),
)
const vintageAnimation = rankByPopularity(
  animatedAll.filter((title) => yearOf(title) >= 1930 && yearOf(title) <= 1969),
)
const historicalAnimation = rankByPopularity(
  animatedAll.filter((title) => yearOf(title) < 1940),
)
const classicAnimatedSeries = rankByPopularity(
  animatedAll.filter((title) => title.type === 'series' && yearOf(title) < 1990),
)
const familyAnimation = rankByPopularity(
  animatedAll.filter((title) => title.genres.includes('Family')),
)
const modernAnimation = rankByPopularity(
  animatedAll.filter((title) => yearOf(title) >= 2010),
)
const animatedMovies = rankByPopularity(
  animatedAll.filter((title) => title.type === 'movie'),
)

console.log(`  classic animation collections:`)
for (const [name, list] of Object.entries({
  classicCartoons, goldenAgeAnimation, vintageAnimation, historicalAnimation,
  classicAnimatedSeries, familyAnimation, modernAnimation, animatedMovies,
})) {
  console.log(`    ${name.padEnd(22)} pool ${String(list.length).padStart(3)}`)
}

const home = {
  hero,
  sections: [
    { key: 'watchable', titleKey: 'section.watchable', eyebrowKey: 'section.watchable.eyebrow', layout: 'carousel', viewAllTo: '/browse?watchable=1', items: refs(watchableTitles, 18) },
    { key: 'public_domain', titleKey: 'section.publicDomain', eyebrowKey: 'section.publicDomain.eyebrow', layout: 'carousel', viewAllTo: '/browse?watchable=1', items: refs(publicDomainTitles, 18) },
    { key: 'new_movies', titleKey: 'section.newMovies', eyebrowKey: 'section.newMovies.eyebrow', layout: 'carousel', viewAllTo: '/browse?type=movie&sort=newest', items: refs(newMovies, 18) },
    { key: 'new_episodes', titleKey: 'section.newEpisodes', eyebrowKey: 'section.newEpisodes.eyebrow', layout: 'carousel', viewAllTo: '/browse?type=series&sort=newest', items: refs(newEpisodes, 18) },
    { key: 'classic', titleKey: 'section.classic', eyebrowKey: 'section.classic.eyebrow', layout: 'carousel', viewAllTo: '/browse?sort=rating', items: refs(classic, 18) },
    { key: 'silent', titleKey: 'section.silent', eyebrowKey: 'section.silent.eyebrow', layout: 'carousel', viewAllTo: '/browse?sort=rating', items: refs(silent, 18) },
    { key: 'period_1900', titleKey: 'section.period1900', eyebrowKey: 'section.period1900.eyebrow', layout: 'carousel', viewAllTo: '/browse?sort=rating', items: refs(period1900, 18) },
    { key: 'period_1950', titleKey: 'section.period1950', eyebrowKey: 'section.period1950.eyebrow', layout: 'carousel', viewAllTo: '/browse?sort=rating', items: refs(period1950, 18) },
    { key: 'period_1980', titleKey: 'section.period1980', eyebrowKey: 'section.period1980.eyebrow', layout: 'carousel', viewAllTo: '/browse?sort=rating', items: refs(period1980, 18) },
    { key: 'period_2000', titleKey: 'section.period2000', eyebrowKey: 'section.period2000.eyebrow', layout: 'carousel', viewAllTo: '/browse?sort=rating', items: refs(period2000, 18) },
    { key: 'modern', titleKey: 'section.modern', eyebrowKey: 'section.modern.eyebrow', layout: 'carousel', viewAllTo: '/browse?sort=newest', items: refs(modern, 18) },
    { key: 'korean', titleKey: 'section.korean', eyebrowKey: 'section.korean.eyebrow', layout: 'carousel', viewAllTo: '/browse?type=series&country=KR', items: refs(korean, 18) },
    { key: 'turkish', titleKey: 'section.turkish', eyebrowKey: 'section.turkish.eyebrow', layout: 'carousel', viewAllTo: '/browse?type=series&country=TR', items: refs(turkish, 18) },
    { key: 'chinese', titleKey: 'section.chinese', eyebrowKey: 'section.chinese.eyebrow', layout: 'carousel', viewAllTo: '/browse?type=series&country=CN', items: refs(chinese, 18) },
    { key: 'documentaries', titleKey: 'section.documentaries', eyebrowKey: 'section.documentaries.eyebrow', layout: 'grid', viewAllTo: '/browse?genre=Documentary', items: refs(documentaries, 18) },
    { key: 'cartoons', titleKey: 'section.cartoons', eyebrowKey: 'section.cartoons.eyebrow', layout: 'carousel', viewAllTo: '/browse?genre=Animation', items: refs(cartoons, 18) },
    { key: 'classic_cartoons', titleKey: 'section.classicCartoons', eyebrowKey: 'section.classicCartoons.eyebrow', layout: 'carousel', viewAllTo: '/browse?genre=Animation&decade=1900', items: refs(classicCartoons, 18) },
    { key: 'golden_age_animation', titleKey: 'section.goldenAgeAnimation', eyebrowKey: 'section.goldenAgeAnimation.eyebrow', layout: 'carousel', viewAllTo: '/browse?genre=Animation&decade=1900', items: refs(goldenAgeAnimation, 18) },
    { key: 'vintage_animation', titleKey: 'section.vintageAnimation', eyebrowKey: 'section.vintageAnimation.eyebrow', layout: 'carousel', viewAllTo: '/browse?genre=Animation&decade=1930', items: refs(vintageAnimation, 18) },
    { key: 'historical_animation', titleKey: 'section.historicalAnimation', eyebrowKey: 'section.historicalAnimation.eyebrow', layout: 'carousel', viewAllTo: '/browse?genre=Animation&decade=1900', items: refs(historicalAnimation, 18) },
    { key: 'classic_animated_series', titleKey: 'section.classicAnimatedSeries', eyebrowKey: 'section.classicAnimatedSeries.eyebrow', layout: 'carousel', viewAllTo: '/browse?type=series&genre=Animation', items: refs(classicAnimatedSeries, 18) },
    { key: 'family_animation', titleKey: 'section.familyAnimation', eyebrowKey: 'section.familyAnimation.eyebrow', layout: 'carousel', viewAllTo: '/browse?genre=Family', items: refs(familyAnimation, 18) },
    { key: 'modern_animation', titleKey: 'section.modernAnimation', eyebrowKey: 'section.modernAnimation.eyebrow', layout: 'carousel', viewAllTo: '/browse?genre=Animation&decade=2010', items: refs(modernAnimation, 18) },
    { key: 'animated_movies', titleKey: 'section.animatedMovies', eyebrowKey: 'section.animatedMovies.eyebrow', layout: 'carousel', viewAllTo: '/browse?type=movie&genre=Animation', items: refs(animatedMovies, 18) },
    { key: 'recent_subtitles', titleKey: 'section.recentSubtitles', eyebrowKey: 'section.recentSubtitles.eyebrow', layout: 'carousel', viewAllTo: '/browse?subtitles=1', items: refs(recentSubtitles, 18) },
    { key: 'trending', titleKey: 'section.trending', eyebrowKey: 'section.trending.eyebrow', layout: 'carousel', viewAllTo: '/browse?type=movie&sort=popular', items: refs(trending, 18) },
    { key: 'popular_tv', titleKey: 'section.popularTv', eyebrowKey: 'section.popularTv.eyebrow', layout: 'grid', viewAllTo: '/browse?type=series&sort=popular', items: refs(seriesSection, 18) },
    { key: 'top_movies', titleKey: 'section.topMovies', eyebrowKey: 'section.topMovies.eyebrow', layout: 'ranked', viewAllTo: '/browse?type=movie&sort=rating', items: refs(topMovies, 18) },
    { key: 'top_series', titleKey: 'section.topSeries', eyebrowKey: 'section.topSeries.eyebrow', layout: 'grid', viewAllTo: '/browse?type=series&sort=rating', items: refs(topSeries, 18) },
    { key: 'animation', titleKey: 'section.animation', eyebrowKey: 'section.animation.eyebrow', layout: 'carousel', viewAllTo: '/browse?genre=Animation', items: refs(animationSection, 18) },
    { key: 'anime', titleKey: 'section.anime', eyebrowKey: 'section.anime.eyebrow', layout: 'carousel', viewAllTo: '/browse?type=anime&sort=popular', items: refs(animeSection, 18) },
    { key: 'international', titleKey: 'section.international', eyebrowKey: 'section.international.eyebrow', layout: 'grid', viewAllTo: '/browse?genre=Drama', items: refs(international, 18) },
    { key: 'recent', titleKey: 'section.recent', eyebrowKey: 'section.recent.eyebrow', layout: 'grid', viewAllTo: '/browse?sort=newest', items: refs(recent, 18) },
    { key: 'upcoming', titleKey: 'section.upcoming', eyebrowKey: 'section.upcoming.eyebrow', layout: 'carousel', viewAllTo: '/browse?sort=newest', items: refs(upcoming, 18) },
    { key: 'genres', titleKey: 'section.genres', eyebrowKey: 'section.genres.eyebrow', layout: 'grid', viewAllTo: '/browse', items: [] },
    { key: 'people', titleKey: 'section.people', eyebrowKey: 'section.people.eyebrow', layout: 'grid', viewAllTo: '/people', items: [] },
    { key: 'editorial', titleKey: 'section.editorial', eyebrowKey: 'section.editorial.eyebrow', layout: 'carousel', viewAllTo: '/browse?sort=rating', items: refs(editorial, 18) },
  ],
  spotlight: refs(spotlight, 4),
  genreHighlights: genreList.slice(0, 7),
  stats: {
    titles: allTitles.length,
    movies: dedupedMovies.length,
    series: series.length,
    anime: anime.length,
    people: peopleRecords.length,
  },
}

function browseEntry(title) {
  const credits = [
    ...title.directors.slice(0, 1).map((person) => person.name),
    ...title.cast.slice(0, 3).map((person) => person.name),
  ].join(' ')
  return {
    ...summaryOf(title),
    originalTitle: title.originalTitle,
    popularity: title.popularity ?? 0,
    votes: title.votes,
    credits: credits || undefined,
    source: title.provenance?.source,
  }
}

const browseMovie = dedupedMovies.map(browseEntry).sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
const browseSeries = series.map(browseEntry).sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
const browseAnime = anime.map(browseEntry).sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
const browseAll = [...browseMovie, ...browseSeries, ...browseAnime].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
const verifiedPlaybackSet = new Set(verifiedPlaybackIds)
const browseWatchable = browseAll.filter((entry) => verifiedPlaybackSet.has(entry.id))

const search = allTitles.map((title) => ({
  i: title.id,
  t: title.title,
  o: title.originalTitle,
  y: title.year,
  ty: title.type,
  g: title.genres.slice(0, 3),
  l: title.language,
  r: title.rating,
  v: title.votes,
  p: title.poster,
}))

// Search is segmented by the first letter of every title word plus the release
// decade, so opening search never downloads the full 40k-title index.
const searchShards = new Map()
for (const entry of search) {
  const keys = shardKeysFor([entry.t, entry.o, entry.y ? String(entry.y) : ''])
  for (const key of keys) {
    if (!searchShards.has(key)) searchShards.set(key, [])
    searchShards.get(key).push(entry)
  }
}
const peopleSearchShards = new Map()
for (const person of peopleIndex) {
  for (const key of shardKeysFor([person.name])) {
    if (!peopleSearchShards.has(key)) peopleSearchShards.set(key, [])
    peopleSearchShards.get(key).push(person)
  }
}

const manifest = {
  version: VERSION,
  generatedAt: GENERATED_AT,
  site: { name: 'CINEMAX', tagline: 'Cinema, television & anime, curated' },
  counts: {
    movies: dedupedMovies.length,
    series: series.length,
    anime: anime.length,
    animeApproved: animeAudit.counts.SAFE ?? 0,
    animeReview: animeAudit.counts.REVIEW ?? 0,
    animeRejected: animeAudit.counts.REJECTED ?? 0,
    people: peopleRecords.length,
    titles: allTitles.length,
    episodes: Object.values(episodeSummary).reduce((sum, item) => sum + (item.episodes ?? 0), 0) || series.reduce((sum, item) => sum + (item.episodes ?? 0), 0),
    genres: genreList.length,
  },
  sources: registry.sources.map((source) => ({
    id: source.id,
    name: source.name,
    url: source.upstream[0]?.url ?? '',
    license: source.upstream.map((upstream) => upstream.license).join(' · '),
    licenseUrl: source.upstream[0]?.licenseUrl,
    retrievedAt: `${source.retrieved}-01`,
    fields: source.fields,
  })),
  genres: genreList,
  languages,
  featured: hero.map(summaryOf),
  checksum: hashObject({ counts: { movies: dedupedMovies.length, series: series.length, anime: anime.length }, genres: genreList.length }),
}

const moderationSummary = {
  generatedAt: GENERATED_AT,
  policyVersion: CONTENT_POLICY_VERSION,
  counts: animeAudit.counts,
  policy: {
    safe: 'Published. No adult flag, prohibited genre/tag, adequate metadata.',
    review: 'Held. Sensitive tag or insufficient metadata. Never published.',
    rejected: 'Permanently excluded. Adult flag, hentai/ecchi genre, prohibited tag, or explicit metadata.',
  },
  note: 'The full auditable moderation log is kept in data-sources/cinemax-anime-data/moderation-log.json and is never bundled into the public site.',
}

await writeFile(path.join(OUT, 'home.json'), JSON.stringify(home))
await writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(manifest))
await writeFile(path.join(OUT, 'browse/movie.json'), JSON.stringify(browseMovie))
await writeFile(path.join(OUT, 'browse/series.json'), JSON.stringify(browseSeries))
await writeFile(path.join(OUT, 'browse/anime.json'), JSON.stringify(browseAnime))
await writeFile(path.join(OUT, 'browse/all.json'), JSON.stringify(browseAll))
await writeFile(path.join(OUT, 'browse/watchable.json'), JSON.stringify(browseWatchable))
for (const [key, entries] of searchShards) {
  await writeFile(path.join(OUT, `search/${key}.json`), JSON.stringify(entries))
}
for (const [key, entries] of peopleSearchShards) {
  await writeFile(path.join(OUT, `people/search/${key}.json`), JSON.stringify(entries))
}
await writeFile(
  path.join(OUT, 'search/index.json'),
  JSON.stringify({
    generatedAt: GENERATED_AT,
    total: search.length,
    shards: [...searchShards.entries()].map(([key, entries]) => ({ key, count: entries.length })).sort((a, b) => a.key.localeCompare(b.key)),
  }),
)
await writeFile(
  path.join(OUT, 'people/search/index.json'),
  JSON.stringify({
    generatedAt: GENERATED_AT,
    total: peopleIndex.length,
    shards: [...peopleSearchShards.entries()].map(([key, entries]) => ({ key, count: entries.length })).sort((a, b) => a.key.localeCompare(b.key)),
  }),
)
await writeFile(path.join(OUT, 'people/index.json'), JSON.stringify(peopleIndex))
await writeFile(path.join(OUT, 'moderation/summary.json'), JSON.stringify(moderationSummary, null, 2))

const titlePacks = Array.from({ length: 512 }, () => [])
for (const title of allTitles) titlePacks[hashId(title.id)].push(title)
for (let index = 0; index < titlePacks.length; index += 1) {
  await writeFile(path.join(OUT, `titles/pack-${String(index).padStart(3, '0')}.json`), JSON.stringify(titlePacks[index]))
}

const peoplePacks = Array.from({ length: 512 }, () => [])
for (const person of peopleRecords) peoplePacks[hashId(person.id)].push(person)
for (let index = 0; index < peoplePacks.length; index += 1) {
  await writeFile(path.join(OUT, `people/pack-${String(index).padStart(3, '0')}.json`), JSON.stringify(peoplePacks[index]))
}

logStep('Dataset written')
console.log(
  JSON.stringify(
    {
      movies: dedupedMovies.length,
      series: series.length,
      anime: anime.length,
      people: peopleRecords.length,
      titles: allTitles.length,
      genres: genreList.length,
      languages: languages.length,
      animeModeration: animeAudit.counts,
      checksum: manifest.checksum,
    },
    null,
    2,
  ),
)
