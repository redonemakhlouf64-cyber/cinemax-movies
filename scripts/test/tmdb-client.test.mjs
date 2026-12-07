import assert from 'node:assert/strict'
import test from 'node:test'
import { createTmdbClient, TmdbApiError } from '../lib/tmdb.mjs'

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  })
}

test('requires a credential and never invents one', () => {
  assert.throws(() => createTmdbClient({}), /credentials/)
})

test('uses the bearer token in an Authorization header', async () => {
  const calls = []
  const client = createTmdbClient({
    readAccessToken: 'token-for-test',
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), headers: init.headers })
      return jsonResponse({ id: 597, title: 'Titanic' })
    },
  })
  const movie = await client.movie(597)
  assert.equal(movie.id, 597)
  assert.equal(calls[0].headers.Authorization, 'Bearer token-for-test')
  assert.equal(new URL(calls[0].url).searchParams.has('api_key'), false)
  assert.match(calls[0].url, /append_to_response=credits/)
})

test('prefers the v3 api key when both credential forms are present', async () => {
  const calls = []
  const client = createTmdbClient({
    readAccessToken: 'stale-token-for-test',
    apiKey: 'v3-test-key',
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), headers: init.headers })
      return jsonResponse({ id: 597, title: 'Titanic' })
    },
  })
  await client.movie(597)
  const parsed = new URL(calls[0].url)
  assert.equal(parsed.searchParams.get('api_key'), 'v3-test-key')
  assert.equal(calls[0].headers.Authorization, undefined)
})

test('supports a v3 api key without placing it in the error message', async () => {
  const calls = []
  const client = createTmdbClient({
    apiKey: 'v3-test-key',
    fetchImpl: async (url) => {
      calls.push(String(url))
      return jsonResponse({ page: 1, results: [] })
    },
  })
  await client.searchTv('Game of Thrones', 2011)
  const parsed = new URL(calls[0])
  assert.equal(parsed.searchParams.get('api_key'), 'v3-test-key')
  assert.equal(parsed.searchParams.get('first_air_date_year'), '2011')
  assert.equal(parsed.searchParams.get('include_adult'), 'false')

  const failing = createTmdbClient({
    apiKey: 'do-not-copy-this-key',
    fetchImpl: async () => jsonResponse({}, { status: 404 }),
  })
  await assert.rejects(() => failing.tv(999999999), (error) => {
    assert.ok(error instanceof TmdbApiError)
    assert.equal(error.status, 404)
    assert.doesNotMatch(error.message, /do-not-copy-this-key/)
    return true
  })
})

test('retries a rate-limited request inside the client', async () => {
  let calls = 0
  const client = createTmdbClient({
    readAccessToken: 'token-for-test',
    maxRetries: 1,
    fetchImpl: async () => {
      calls += 1
      if (calls === 1) return jsonResponse({}, { status: 429, headers: { 'retry-after': '0' } })
      return jsonResponse({ id: 1399, name: 'Game of Thrones' })
    },
  })
  const tv = await client.tv(1399)
  assert.equal(tv.id, 1399)
  assert.equal(calls, 2)
})

test('uses the official find endpoint and external source parameter', async () => {
  let captured = ''
  const client = createTmdbClient({
    readAccessToken: 'token-for-test',
    fetchImpl: async (url) => {
      captured = String(url)
      return jsonResponse({ movie_results: [], tv_results: [{ id: 1399 }] })
    },
  })
  const result = await client.find('tt0944947', 'imdb_id')
  const parsed = new URL(captured)
  assert.equal(parsed.pathname, '/3/find/tt0944947')
  assert.equal(parsed.searchParams.get('external_source'), 'imdb_id')
  assert.equal(result.tv_results[0].id, 1399)
})
