import { createWriteStream } from 'node:fs'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import path from 'node:path'

const CACHE = path.resolve('.data-cache')
await mkdir(CACHE, { recursive: true })

const files = [
  {
    name: 'tmdb_full.csv',
    url: 'https://huggingface.co/datasets/ada-datadruids/full_tmdb_movies_dataset/resolve/main/TMDB_movie_dataset_v11.csv',
    minBytes: 400_000_000,
  },
  {
    name: 'tmdb10k.csv',
    url: 'https://huggingface.co/datasets/bloc4488/TMDB-all-movies/resolve/main/TMDB_10k_movies.csv',
    minBytes: 8_000_000,
  },
  {
    name: 'credits.csv',
    url: 'https://huggingface.co/datasets/gaygaaa/TheMoviesDataset/resolve/main/credits.csv',
    minBytes: 150_000_000,
  },
  {
    name: 'titles.json.gz',
    url: 'https://quantavil.github.io/imdb-dataset/titles.json.gz',
    minBytes: 3_000_000,
  },
  {
    name: 'tvmaze.parquet',
    url: 'https://huggingface.co/datasets/LeData/media-metadata-tvmaze-shows/resolve/main/data/train-00000-of-00001.parquet',
    minBytes: 20_000_000,
  },
  {
    name: 'title.episode.tsv.gz',
    url: 'https://datasets.imdbws.com/title.episode.tsv.gz',
    minBytes: 40_000_000,
  },
  {
    name: 'title.basics.tsv.gz',
    url: 'https://datasets.imdbws.com/title.basics.tsv.gz',
    minBytes: 180_000_000,
  },
]

async function existsWithSize(file, minBytes) {
  try {
    const info = await stat(file)
    return info.size >= minBytes
  } catch {
    return false
  }
}

async function download({ name, url, minBytes }) {
  const target = path.join(CACHE, name)
  if (await existsWithSize(target, minBytes)) {
    console.log(`✓ ${name} already present`)
    return
  }
  console.log(`↓ ${name}`)
  const response = await fetch(url, { redirect: 'follow' })
  if (!response.ok || !response.body) throw new Error(`Download failed: ${url} (${response.status})`)
  const total = Number(response.headers.get('content-length') ?? 0)
  let received = 0
  let lastShown = 0
  const stream = Readable.fromWeb(response.body)
  stream.on('data', (buffer) => {
    received += buffer.length
    const pct = total ? Math.floor((received / total) * 100) : 0
    if (pct >= lastShown + 10) {
      lastShown = pct
      process.stdout.write(`  ${pct}%\r`)
    }
  })
  const temp = `${target}.part`
  await pipeline(stream, createWriteStream(temp))
  const info = await stat(temp)
  if (info.size < minBytes) throw new Error(`${name} is smaller than expected (${info.size} bytes)`)
  const { rename } = await import('node:fs/promises')
  await rename(temp, target)
  console.log(`✓ ${name} (${(info.size / 1_000_000).toFixed(1)} MB)`)
}

for (const file of files) await download(file)

const animePath = path.join(CACHE, 'anilist.json')
let animeExists = false
try {
  const info = await stat(animePath)
  animeExists = info.size > 100_000
} catch {
  animeExists = false
}

if (animeExists) {
  console.log('✓ anilist.json already present')
} else {
  console.log('↓ AniList public GraphQL API (60 pages × 50 entries)')
  const query = `
    query ($page: Int) {
      Page(page: $page, perPage: 50) {
        pageInfo { currentPage hasNextPage total }
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
          id
          idMal
          type
          format
          status
          title { romaji english native }
          description(asHtml: false)
          startDate { year month day }
          endDate { year }
          season
          seasonYear
          episodes
          duration
          averageScore
          meanScore
          popularity
          favourites
          genres
          coverImage { extraLarge large color }
          bannerImage
          studios { nodes { id name isAnimationStudio } }
          tags { name rank isMediaSpoiler isGeneralSpoiler }
          staff(perPage: 8) {
            edges { role node { id name { full } image { medium } } }
          }
          isAdult
        }
      }
    }
  `
  const media = []
  for (let page = 1; page <= 60; page += 1) {
    const response = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { page } }),
    })
    if (!response.ok) throw new Error(`AniList request failed (${response.status}) on page ${page}`)
    const payload = await response.json()
    if (payload.errors) throw new Error(`AniList error: ${JSON.stringify(payload.errors).slice(0, 300)}`)
    const items = payload.data?.Page?.media ?? []
    media.push(...items)
    if (page % 10 === 0) console.log(`  page ${page}/60 · ${media.length} entries`)
    if (!payload.data?.Page?.pageInfo?.hasNextPage) break
    await new Promise((resolve) => setTimeout(resolve, 650))
  }
  const unique = [...new Map(media.map((item) => [item.id, item])).values()]
  await writeFile(animePath, JSON.stringify({ retrievedAt: new Date().toISOString(), source: 'https://anilist.co', media: unique }, null, 0))
  console.log(`✓ anilist.json (${unique.length} entries)`)
}

console.log('\nAll source snapshots are present.')
