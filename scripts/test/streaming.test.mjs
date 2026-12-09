/**
 * Isolated unit tests for the pure streaming/verification logic.
 *
 * These modules contain the safety rules that decide whether a source may be
 * played inside the app, so regressions here are both a trust and a legal
 * risk. They have no DOM or network dependencies, which is why they can run
 * under Node's built-in test runner with type stripping instead of a browser.
 *
 * Run: npm run test:units
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { isSafeMediaUrl, sanitizeSource, displayHost } from '../../src/services/streaming/playback-security.ts'
import { validateSource } from '../../src/services/streaming/source-validation.ts'
import {
  providerPermitsInternalPlayback,
  sourcePermitsInternalPlayback,
} from '../../src/services/streaming/embedding-permissions.ts'
import { handlePlaybackError } from '../../src/services/streaming/playback-error-handler.ts'
import { canPlaySource, sourceLabel } from '../../src/services/streaming/media-compatibility.ts'

const source = (overrides = {}) => ({
  id: 's1',
  providerId: 'internet-archive-public-domain',
  providerName: 'Internet Archive',
  type: 'native-video',
  url: 'https://archive.org/download/film/film.mp4',
  mimeType: 'video/mp4',
  quality: '720p',
  bytes: 250_000_000,
  durationSeconds: 5400,
  license: 'Public domain',
  licenseUrl: 'https://archive.org/details/film',
  rightsHolder: 'Internet Archive',
  jurisdiction: 'US',
  allowedRegions: ['worldwide'],
  embedding: 'native',
  authorization: 'INTERNAL_PLAYBACK_ALLOWED',
  status: 'INTERNAL_PLAYBACK_ALLOWED',
  evidence: { checkedAt: '2026-12-01T00:00:00Z' },
  audioTracks: [],
  subtitles: [],
  restrictions: [],
  attribution: 'Internet Archive',
  ...overrides,
})

const provider = (overrides = {}) => ({
  id: 'internet-archive-public-domain',
  name: 'Internet Archive',
  endpoint: 'https://archive.org',
  type: 'archive',
  license: 'Public domain',
  permittedUsage: ['streaming', 'embedding'],
  internalPlayback: true,
  embedding: true,
  languages: ['en'],
  categories: ['film'],
  reliability: 'high',
  lastSync: '2026-12-01',
  lastVerification: '2026-12-01',
  errors: [],
  ...overrides,
})

test('isSafeMediaUrl only accepts HTTPS on approved hosts', () => {
  assert.equal(isSafeMediaUrl('https://archive.org/download/a/b.mp4'), true)
  assert.equal(isSafeMediaUrl('https://download.blender.org/movie.mp4'), true)
  assert.equal(isSafeMediaUrl('https://sub.archive.org/file.mp4'), true)
  assert.equal(isSafeMediaUrl('http://archive.org/file.mp4'), false, 'plain HTTP must be rejected')
  assert.equal(isSafeMediaUrl('https://evilarchive.org/file.mp4'), false, 'suffix confusion must fail')
  assert.equal(isSafeMediaUrl('https://archive.org.evil.com/file.mp4'), false)
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false)
  assert.equal(isSafeMediaUrl('not a url'), false)
})

test('sanitizeSource returns a copy for a fully valid source', () => {
  const input = source()
  const cleaned = sanitizeSource(input)
  assert.ok(cleaned)
  assert.notEqual(cleaned, input)
  assert.equal(cleaned.url, input.url)
})

test('sanitizeSource rejects unsafe or non-native sources', () => {
  assert.equal(sanitizeSource(source({ url: 'http://archive.org/a.mp4' })), null)
  assert.equal(sanitizeSource(source({ embedding: 'iframe' })), null)
  assert.equal(sanitizeSource(source({ status: 'EXTERNAL_ONLY' })), null)
})

test('sanitizeSource keeps only verified VTT subtitle tracks', () => {
  const verified = {
    id: 'en',
    language: 'en',
    label: 'English',
    format: 'vtt',
    kind: 'subtitles',
    url: 'https://archive.org/a.vtt',
    source: 'archive',
    license: 'PD',
    verified: true,
  }
  const cleaned = sanitizeSource(
    source({
      subtitles: [
        verified,
        { ...verified, id: 'bad-format', format: 'srt' },
        { ...verified, id: 'unverified', verified: false },
      ],
    }),
  )
  assert.ok(cleaned)
  assert.deepEqual(cleaned.subtitles.map((track) => track.id), ['en'])
})

test('displayHost returns the hostname or an empty string', () => {
  assert.equal(displayHost('https://archive.org/download/a.mp4'), 'archive.org')
  assert.equal(displayHost('not a url'), '')
})

test('validateSource accepts a fully evidenced source', () => {
  assert.deepEqual(validateSource(source()), { valid: true, reasons: [] })
})

test('validateSource reports every missing requirement', () => {
  const result = validateSource(
    source({
      status: 'EXTERNAL_ONLY',
      embedding: 'iframe',
      url: 'http://insecure.example/a.mp4',
      mimeType: '',
      license: '',
      licenseUrl: '',
      evidence: {},
    }),
  )
  assert.equal(result.valid, false)
  assert.equal(result.reasons.length, 6)
  assert.ok(result.reasons.some((reason) => reason.includes('status')))
  assert.ok(result.reasons.some((reason) => reason.includes('embedding')))
  assert.ok(result.reasons.some((reason) => reason.includes('approved HTTPS host')))
  assert.ok(result.reasons.some((reason) => reason.includes('media type')))
  assert.ok(result.reasons.some((reason) => reason.includes('licence evidence')))
  assert.ok(result.reasons.some((reason) => reason.includes('verification timestamp')))
})

test('providerPermitsInternalPlayback requires a known, fully-permitted provider', () => {
  assert.equal(providerPermitsInternalPlayback(provider()), true)
  assert.equal(providerPermitsInternalPlayback(provider({ id: 'unknown-provider' })), false)
  assert.equal(providerPermitsInternalPlayback(provider({ internalPlayback: false })), false)
  assert.equal(providerPermitsInternalPlayback(provider({ embedding: false })), false)
  assert.equal(providerPermitsInternalPlayback(provider({ permittedUsage: ['embedding'] })), false)
  assert.equal(providerPermitsInternalPlayback(provider({ permittedUsage: ['streaming'] })), false)
})

test('sourcePermitsInternalPlayback needs a provider and matching authorisation', () => {
  assert.equal(sourcePermitsInternalPlayback(source(), provider()), true)
  assert.equal(sourcePermitsInternalPlayback(source(), undefined), false)
  assert.equal(sourcePermitsInternalPlayback(source({ authorization: 'EXTERNAL_ONLY' }), provider()), false)
  assert.equal(sourcePermitsInternalPlayback(source({ status: 'EXTERNAL_ONLY' }), provider()), false)
  assert.equal(sourcePermitsInternalPlayback(source({ rightsHolder: '' }), provider()), false)
  assert.equal(sourcePermitsInternalPlayback(source(), provider({ id: 'unknown-provider' })), false)
})

test('handlePlaybackError maps native media error codes', () => {
  assert.equal(handlePlaybackError({ code: 1 }).code, 'ABORTED')
  assert.equal(handlePlaybackError({ code: 2 }).code, 'NETWORK')
  assert.equal(handlePlaybackError({ code: 3 }).code, 'DECODE')
  assert.equal(handlePlaybackError({ code: 4 }).code, 'UNSUPPORTED')
  assert.equal(handlePlaybackError({ code: 3 }).retryable, false)
  assert.equal(handlePlaybackError({ code: 2 }).retryable, true)
})

test('handlePlaybackError falls back to a retryable unknown failure', () => {
  for (const value of [null, undefined, { code: 99 }]) {
    const failure = handlePlaybackError(value)
    assert.equal(failure.code, 'UNKNOWN')
    assert.equal(failure.retryable, true)
    assert.ok(failure.message.length > 10)
  }
})

test('canPlaySource is optimistic outside the browser', () => {
  assert.equal(canPlaySource(source()), true)
})

test('sourceLabel combines provider, quality and rounded size', () => {
  assert.equal(sourceLabel(source()), 'Internet Archive · 720p · 250 MB')
  assert.equal(sourceLabel(source({ bytes: undefined, quality: '' })), 'Internet Archive')
})
