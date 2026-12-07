import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const file = JSON.parse(await readFile('public/data/providers/anilist-trailers.json', 'utf8'))
const YOUTUBE_KEY = /^[A-Za-z0-9_-]{11}$/

test('AniList trailer map is derived and source-attributed', () => {
  assert.equal(file.version, 1)
  assert.equal(file.source, 'AniList GraphQL API v2')
  assert.match(file.method, /AniList/)
  assert.match(file.attribution, /AniList/)
  assert.ok(file.titles && typeof file.titles === 'object')
})

test('every published AniList trailer is a valid YouTube key', () => {
  const entries = Object.entries(file.titles)
  assert.ok(entries.length > 1000, `expected a substantial trailer map, got ${entries.length}`)
  for (const [titleId, record] of entries) {
    assert.match(titleId, /^a-\d+$/)
    assert.equal(record.site, 'youtube')
    assert.match(record.key, YOUTUBE_KEY)
    assert.ok(Number.isSafeInteger(record.anilistId) && record.anilistId > 0)
  }
})
