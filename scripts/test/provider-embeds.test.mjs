import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildEmbedUrl,
  isProviderKeyShape,
  normalizeBaseUrl,
  redactProviderUrl,
} from '../lib/nexstream.mjs'

const key = 'nx_unit_test_key_123456'

test('accepts only the documented HTTPS provider origin', () => {
  assert.equal(normalizeBaseUrl(undefined), 'https://api.codespecters.com')
  assert.equal(normalizeBaseUrl('https://api.codespecters.com/'), 'https://api.codespecters.com')
  assert.throws(() => normalizeBaseUrl('http://api.codespecters.com'), /HTTPS/)
  assert.throws(() => normalizeBaseUrl('https://evil.example'), /approved/)
  assert.throws(() => normalizeBaseUrl('https://user:pass@api.codespecters.com'), /credentials/)
})

test('validates provider key shape', () => {
  assert.equal(isProviderKeyShape(key), true)
  assert.equal(isProviderKeyShape('DEMO_123'), false)
  assert.equal(isProviderKeyShape('nx_short'), false)
})

test('builds documented movie and TV embed routes', () => {
  const movie = new URL(buildEmbedUrl({ baseUrl: 'https://api.codespecters.com', apiKey: key, mediaType: 'movie', tmdbId: 597 }))
  assert.equal(movie.origin, 'https://api.codespecters.com')
  assert.equal(movie.pathname, '/embed/movie/597')
  assert.equal(movie.searchParams.get('apikey'), key)

  const tv = new URL(buildEmbedUrl({ baseUrl: 'https://api.codespecters.com', apiKey: key, mediaType: 'tv', tmdbId: 1399, season: 1, episode: 1 }))
  assert.equal(tv.pathname, '/embed/tv/1399/1/1')
  assert.equal(tv.searchParams.get('apikey'), key)
})

test('rejects invalid ids, seasons and episodes instead of inventing them', () => {
  assert.throws(() => buildEmbedUrl({ baseUrl: 'https://api.codespecters.com', apiKey: key, mediaType: 'movie', tmdbId: 0 }), /TMDB/)
  assert.throws(() => buildEmbedUrl({ baseUrl: 'https://api.codespecters.com', apiKey: key, mediaType: 'movie', tmdbId: 'x' }), /TMDB/)
  assert.throws(() => buildEmbedUrl({ baseUrl: 'https://api.codespecters.com', apiKey: key, mediaType: 'tv', tmdbId: 1399, season: 0, episode: 1 }), /Season/)
  assert.throws(() => buildEmbedUrl({ baseUrl: 'https://api.codespecters.com', apiKey: key, mediaType: 'tv', tmdbId: 1399, season: 1, episode: 0 }), /Episode/)
})

test('redacts the provider key from diagnostics', () => {
  const redacted = redactProviderUrl('https://api.codespecters.com/embed/movie/597?apikey=secret')
  assert.match(redacted, /redacted/)
  assert.doesNotMatch(redacted, /secret/)
})
