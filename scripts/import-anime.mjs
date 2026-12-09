import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { cleanOverview, parseGenres, stripHtml, yearFromDate } from './lib/util.mjs'
import { classifyRecord, screenArtwork, CONTENT_POLICY_VERSION } from './lib/moderation.mjs'

const CACHE = path.resolve('.data-cache')
const raw = JSON.parse(await readFile(path.join(CACHE, 'anilist.json'), 'utf8'))

// Classification is delegated to the single shared policy module so that the
// same rules govern anime, movies, TV and every future source. Anything else
// would let two rule sets drift apart.
function classify(media) {
  const genres = (media.genres ?? []).map((g) => String(g))
  const tags = (media.tags ?? []).map((tag) => tag.name)
  const title = [media.title?.english, media.title?.romaji, media.title?.native].filter(Boolean).join(' ')
  const poster = media.coverImage?.extraLarge ?? media.coverImage?.large ?? ''
  const result = classifyRecord({
    title,
    description: stripHtml(media.description ?? ''),
    genres,
    tags,
    isAdult: Boolean(media.isAdult),
    poster,
    artworkStatus: screenArtwork({ url: poster }),
    kind: 'anime',
    source: 'anilist',
  })
  return { status: result.moderationStatus, reasons: result.reasons }
}

const approved = []
const audit = []
for (const media of raw.media) {
  const { status, reasons } = classify(media)
  const title = media.title?.english || media.title?.romaji || media.title?.native || `Anime ${media.id}`
  const genres = parseGenres(media.genres ?? [])
  if (!genres.includes('Anime')) genres.push('Anime')
  const staff = media.staff?.edges ?? []
  const directors = staff
    .filter((edge) => /director/i.test(edge.role ?? '') && !/episode director/i.test(edge.role ?? ''))
    .map((edge) => ({
      id: edge.node?.id ? `p-ani-${edge.node.id}` : undefined,
      name: edge.node?.name?.full ?? 'Unknown',
    }))
    .filter((person) => person.name !== 'Unknown')
  const writers = staff
    .filter((edge) => /original creator|original story|script|series composition|screenplay/i.test(edge.role ?? ''))
    .map((edge) => ({
      id: edge.node?.id ? `p-ani-${edge.node.id}` : undefined,
      name: edge.node?.name?.full ?? 'Unknown',
    }))
    .filter((person) => person.name !== 'Unknown')
  const studios = (media.studios?.nodes ?? []).filter((studio) => studio.isAnimationStudio !== false).map((studio) => studio.name)
  const trailerKey = String(media.trailer?.site ?? '').toLowerCase() === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(String(media.trailer?.id ?? ''))
    ? String(media.trailer.id)
    : undefined
  const year = media.startDate?.year ?? media.seasonYear ?? yearFromDate(media.startDate?.year)
  const releaseDate = year ? `${year}-${String(media.startDate?.month ?? 1).padStart(2, '0')}-${String(media.startDate?.day ?? 1).padStart(2, '0')}` : undefined

  audit.push({
    id: `a-${media.id}`,
    anilistId: media.id,
    title,
    status,
    reasons,
    isAdult: Boolean(media.isAdult),
    tags: (media.tags ?? []).map((tag) => `${tag.name}:${tag.rank}`),
    genres,
  })

  if (status !== 'SAFE') continue
  if (!media.coverImage?.extraLarge && !media.coverImage?.large) {
    audit[audit.length - 1].status = 'REVIEW'
    audit[audit.length - 1].reasons.push('Missing poster artwork')
    continue
  }

  approved.push({
    id: `a-${media.id}`,
    anilistId: media.id,
    idMal: media.idMal ?? undefined,
    type: 'anime',
    title,
    originalTitle: media.title?.native && media.title.native !== title ? media.title.native : media.title?.romaji !== title ? media.title?.romaji : undefined,
    overview: cleanOverview(media.description),
    tagline: undefined,
    releaseDate,
    year,
    endYear: media.endDate?.year ?? undefined,
    runtime: media.duration ?? undefined,
    episodes: media.episodes ?? undefined,
    rating: media.averageScore ? Math.round((media.averageScore / 10) * 10) / 10 : undefined,
    votes: undefined,
    popularity: media.popularity ?? undefined,
    genres,
    language: 'ja',
    poster: media.coverImage?.extraLarge ?? media.coverImage?.large,
    backdrop: media.bannerImage ?? undefined,
    cast: [],
    directors,
    writers,
    studios: studios.slice(0, 4),
    status: media.status ?? undefined,
    trailerUrl: trailerKey ? `https://www.youtube.com/watch?v=${trailerKey}` : undefined,
    animeFormat: media.format ?? undefined,
    safety: 'SAFE',
    safetyReason: 'Passed conservative metadata classification',
    sourceId: String(media.id),
    provenance: {
      source: 'cinemax-anime-data',
      sourceName: 'AniList',
      sourceUrl: 'https://anilist.co/',
      license: 'AniList API Terms of Use — attribution required',
      fields: ['title', 'description', 'startDate', 'genres', 'averageScore', 'popularity', 'coverImage', 'bannerImage', 'trailer'],
    },
  })
}

const counts = audit.reduce((acc, item) => {
  acc[item.status] = (acc[item.status] ?? 0) + 1
  return acc
}, {})

await writeFile(path.join(CACHE, 'anime.json'), JSON.stringify(approved))
await writeFile(path.join(CACHE, 'anime-audit.json'), JSON.stringify({ generatedAt: new Date().toISOString(), counts, entries: audit }, null, 2))

await mkdir(path.resolve('data-sources/cinemax-anime-data'), { recursive: true })
await writeFile(
  path.resolve('data-sources/cinemax-anime-data/moderation-log.json'),
  JSON.stringify(
    {
      policyVersion: CONTENT_POLICY_VERSION,
      generatedAt: new Date().toISOString(),
      counts,
      policy: {
        safe: 'No adult flag, no prohibited genre or tag, no explicit wording in the title, artwork present and unflagged, adequate description and genre metadata.',
        review: 'Sensitive (non-explicit) tag, mention of sensitive wording in the synopsis, missing description, missing artwork or insufficient metadata. Excluded from all public results.',
        rejected: 'Adult flag, hentai/ecchi/erotic genre or tag, explicit wording in the title, or artwork violating the visual policy. Never published.',
      },
      entries: audit,
    },
    null,
    2,
  ),
)

console.log(`Anime safety classification: ${JSON.stringify(counts)}`)
console.log(`Approved for publication: ${approved.length}`)
