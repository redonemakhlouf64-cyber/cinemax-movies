import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { cleanOverview, parseGenres, stripHtml, yearFromDate } from './lib/util.mjs'

const CACHE = path.resolve('.data-cache')
const raw = JSON.parse(await readFile(path.join(CACHE, 'anilist.json'), 'utf8'))

const HARD_TAGS = new Set(['Hentai', 'Ecchi', 'Lolicon', 'Shotacon', 'Sexual Abuse', 'Explicit Sex', 'BDSM', 'Incest', 'Prostitution', 'Fetish', 'Erotica', 'Rape'])
const SOFT_TAGS = new Set(['Nudity', 'Sexual Content', 'Large Breasts', 'Sadomasochism', 'Voyeur', 'Promiscuity', 'Sexual Humor', 'Female Pervert', 'Male Pervert', 'Gore'])
const EXPLICIT_TEXT = /\b(hentai|pornograph|explicit sex|sexual intercourse|genitals|incest|orgasm|masturbat|prostitut|lolicon|shotacon|rape)\b/i

function classify(media) {
  const reasons = []
  if (media.isAdult) reasons.push('Marked adult by AniList')
  const genres = (media.genres ?? []).map((g) => String(g))
  if (genres.some((g) => /hentai|ecchi/i.test(g))) reasons.push('Explicit or sexualised genre')
  const tags = (media.tags ?? []).map((tag) => tag.name)
  for (const tag of tags) {
    if (HARD_TAGS.has(tag)) reasons.push(`Prohibited tag: ${tag}`)
  }
  const titleText = [media.title?.english, media.title?.romaji, media.title?.native].filter(Boolean).join(' ')
  const description = stripHtml(media.description ?? '')
  if (EXPLICIT_TEXT.test(titleText) || EXPLICIT_TEXT.test(description)) reasons.push('Explicit wording in metadata')
  if (reasons.length) return { status: 'REJECTED', reasons: [...new Set(reasons)] }

  const review = []
  for (const tag of tags) if (SOFT_TAGS.has(tag)) review.push(`Sensitive tag: ${tag}`)
  if (!description || description.length < 40) review.push('Insufficient description for classification')
  if (!genres.length) review.push('Missing genre metadata')
  if (review.length) return { status: 'REVIEW', reasons: [...new Set(review)] }
  return { status: 'SAFE', reasons: ['Passed conservative metadata classification'] }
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
    animeFormat: media.format ?? undefined,
    safety: 'SAFE',
    safetyReason: 'Passed conservative metadata classification',
    sourceId: String(media.id),
    provenance: {
      source: 'cinemax-anime-data',
      sourceName: 'AniList',
      sourceUrl: 'https://anilist.co/',
      license: 'AniList API Terms of Use — attribution required',
      fields: ['title', 'description', 'startDate', 'genres', 'averageScore', 'popularity', 'coverImage', 'bannerImage'],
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
      policyVersion: '2.0',
      generatedAt: new Date().toISOString(),
      counts,
      policy: {
        safe: 'No adult flag, no prohibited genre or tag, adequate description and genre metadata.',
        review: 'Sensitive (non-explicit) tag, missing description or insufficient metadata. Excluded from all public results.',
        rejected: 'Adult flag, hentai/ecchi genre, prohibited sexual tag, or explicit wording in metadata. Never published.',
      },
      entries: audit,
    },
    null,
    2,
  ),
)

console.log(`Anime safety classification: ${JSON.stringify(counts)}`)
console.log(`Approved for publication: ${approved.length}`)
