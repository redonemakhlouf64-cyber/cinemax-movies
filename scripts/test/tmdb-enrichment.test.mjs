import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createTmdbClient,
  normalizeWatchProviders,
  pickOfficialTrailer,
  safeWatchLink,
  youtubeTrailerUrl,
} from '../lib/tmdb.mjs'

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  })
}

test('requests the documented videos and watch-provider endpoints', async () => {
  const calls = []
  const client = createTmdbClient({
    readAccessToken: 'test-token',
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), headers: init.headers })
      return jsonResponse({ results: [] })
    },
  })
  await client.videos('movie', 597)
  await client.watchProviders('tv', 1399)
  assert.equal(new URL(calls[0].url).pathname, '/3/movie/597/videos')
  assert.equal(new URL(calls[1].url).pathname, '/3/tv/1399/watch/providers')
  assert.equal(calls[0].headers.Authorization, 'Bearer test-token')
  assert.throws(() => client.videos('person', 1), /media type/)
  assert.throws(() => client.watchProviders('movie', 0), /positive integer/)
})

test('accepts only official YouTube trailers', () => {
  const videos = [
    { key: 'AAAAAAAAAAA', site: 'YouTube', type: 'Teaser', official: true, name: 'Teaser', iso_639_1: 'en' },
    { key: 'BBBBBBBBBBB', site: 'YouTube', type: 'Trailer', official: false, name: 'Fan upload', iso_639_1: 'en' },
    { key: 'CCCCCCCCCCC', site: 'Vimeo', type: 'Trailer', official: true, name: 'Vimeo', iso_639_1: 'en' },
    { key: 'DDDDDDDDDDD', site: 'YouTube', type: 'Trailer', official: true, name: 'Trailer', iso_639_1: 'fr' },
    { key: 'EEEEEEEEEEE', site: 'YouTube', type: 'Trailer', official: true, name: 'Official trailer', iso_639_1: 'en' },
  ]
  assert.deepEqual(pickOfficialTrailer(videos), { key: 'EEEEEEEEEEE', name: 'Official trailer', language: 'en' })
  assert.deepEqual(
    pickOfficialTrailer(videos.filter((video) => video.key !== 'EEEEEEEEEEE')),
    { key: 'DDDDDDDDDDD', name: 'Trailer', language: 'fr' },
  )
  assert.equal(pickOfficialTrailer(videos.filter((video) => video.official !== true)), null)
})

test('builds YouTube URLs from valid keys only', () => {
  assert.equal(youtubeTrailerUrl('dQw4w9WgXcQ'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  assert.equal(youtubeTrailerUrl('not-a-key'), null)
  assert.equal(youtubeTrailerUrl('javascript:alert(1)'), null)
})

test('accepts only HTTPS TMDB/JustWatch watch links', () => {
  assert.equal(safeWatchLink('https://www.themoviedb.org/movie/597/watch?locale=US'), 'https://www.themoviedb.org/movie/597/watch?locale=US')
  assert.equal(safeWatchLink('https://www.justwatch.com/us/movie/titanic'), 'https://www.justwatch.com/us/movie/titanic')
  assert.equal(safeWatchLink('http://www.themoviedb.org/movie/597/watch'), null)
  assert.equal(safeWatchLink('https://evil.example/movie/597/watch'), null)
  assert.equal(safeWatchLink('javascript:alert(1)'), null)
})

test('normalises regional availability without inventing providers', () => {
  const payload = {
    results: {
      US: {
        link: 'https://www.themoviedb.org/movie/597/watch?locale=US',
        flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.jpg' }],
        buy: [{ provider_id: 2, provider_name: 'Apple TV', logo_path: '/apple.jpg' }],
      },
      GB: {
        link: 'https://evil.example/watch',
        rent: [{ provider_id: 3, provider_name: 'Google Play', logo_path: '/google.jpg' }],
      },
      EG: { link: 'https://www.themoviedb.org/movie/597/watch?locale=EG' },
      XX: { flatrate: [{ provider_id: 1, provider_name: 'Invalid', logo_path: '/invalid.jpg' }] },
    },
  }
  const watch = normalizeWatchProviders(payload, ['US', 'GB', 'EG'])
  assert.deepEqual(Object.keys(watch), ['US', 'GB', 'EG'])
  assert.equal(watch.US.link, 'https://www.themoviedb.org/movie/597/watch?locale=US')
  assert.equal(watch.US.flatrate[0].name, 'Netflix')
  assert.equal(watch.GB.link, undefined)
  assert.equal(watch.GB.rent[0].name, 'Google Play')
  assert.equal(watch.EG.link, 'https://www.themoviedb.org/movie/597/watch?locale=EG')
  assert.equal(watch.EG.flatrate, undefined)
  assert.equal(normalizeWatchProviders(null, ['US']).US, undefined)
})
