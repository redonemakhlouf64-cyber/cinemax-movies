import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

import { diagnostic, fail, hasErrors, ok, summarize } from '../../src/integrations/shared/result.ts'
import { convertSrtToVtt, formatTimestamp, parseTimestamp, parseWebVtt, shiftCues } from '../../src/integrations/subtitles/webvtt.ts'
import { detectPlaybackCapabilities, evaluatePlaybackCapabilities } from '../../src/integrations/playback/capabilities.ts'
import { classifySource } from '../../src/integrations/playback/source-classification.ts'
import { classifyResolution, parseFfprobeJson, parseFrameRate } from '../../src/integrations/quality/probe.ts'
import { matchIdentity, normalizeTitle, validateExternalIds } from '../../src/integrations/metadata/identity.ts'
import {
  createRegistryRecord,
  mergeHealth,
  summarizeRegistry,
  validateRegistryRecord,
} from '../../src/integrations/providers/source-registry.ts'
import { publicJobView, transitionJob, validateJob } from '../../src/integrations/workers/job-contract.ts'
import { buildRegistryAudit } from '../integrations/export-source-registry.ts'
import { probeMediaFile } from '../integrations/probe-media.ts'

const execFileAsync = promisify(execFile)

function sampleRecord() {
  return createRegistryRecord(
    {
      stableMediaId: 'm-45745',
      providerId: 'blender-open-movies',
      sourceType: 'native-video',
      canonicalSourceUrl: 'https://archive.org/download/Sintel/sintel-2048-stereo_512kb.mp4',
      contentIdentity: { title: 'Sintel', year: 2010, type: 'movie' },
      mediaIdentity: {},
      subtitleCapabilities: ['ar', 'en'],
      declaredQuality: 'standard',
      measuredQuality: null,
      authorization: 'INTERNAL_PLAYBACK_ALLOWED',
      lastVerifiedAt: '2026-12-08T12:00:00.000Z',
      lastSuccessfulPlaybackAt: '2026-12-08T12:05:00.000Z',
      health: 'WORKING',
      adapterVersion: 'test/1',
    },
    '2026-12-08T12:06:00.000Z',
  )
}

test('shared result primitives preserve diagnostics', () => {
  const good = ok({ value: 1 }, [diagnostic('INFO', 'fine')])
  assert.equal(good.ok, true)
  assert.equal(good.failure, null)
  assert.equal(hasErrors(good.diagnostics), false)
  assert.match(summarize(good), /ok/)
  const bad = fail('E_TEST', 'broken', [diagnostic('WARN', 'context', 'warning')])
  assert.equal(bad.ok, false)
  assert.equal(bad.value, null)
  assert.equal(bad.failure?.code, 'E_TEST')
  assert.equal(hasErrors(bad.diagnostics), true)
  assert.match(summarize(bad), /E_TEST/)
})

test('WebVTT parser reads cues, RTL, timestamps and rejects bad timings', () => {
  const vtt = '\uFEFFWEBVTT\r\n\r\n00:00:01.000 --> 00:00:03.500 align:start\r\nHello <b>world</b><br>&amp; friends\r\n\r\ncue-2\r\n00:00:04,000 --> 00:00:06,000\r\nمرحبا بالعالم\r\n\r\n00:00:07.000 --> 00:00:06.000\r\nReversed\r\n'
  const parsed = parseWebVtt(vtt)
  assert.equal(parsed.valid, true)
  assert.equal(parsed.hasHeader, true)
  assert.equal(parsed.cues.length, 2)
  assert.equal(parsed.cues[0].text, 'Hello world\n& friends')
  assert.equal(parsed.cues[1].identifier, 'cue-2')
  assert.equal(parsed.direction, 'mixed')
  assert.equal(parseTimestamp('01:02:03.456'), 3723.456)
  assert.equal(parseTimestamp('02:03.5'), 123.5)
  assert.equal(parseTimestamp('99:00'), null)
  assert.equal(formatTimestamp(3723.456), '01:02:03.456')
  assert.equal(parsed.warnings.some((warning) => warning.includes('non-positive')), true)
})

test('SRT conversion and cue shifting are safe', () => {
  const srt = '1\n00:00:01,000 --> 00:00:02,000\nHello\n\n2\n00:00:03,000 --> 00:00:04,000\nWorld\n'
  const vtt = convertSrtToVtt(srt)
  assert.match(vtt, /^WEBVTT/)
  assert.match(vtt, /00:00:01\.000 --> 00:00:02\.000/)
  const shifted = shiftCues(parseWebVtt(vtt).cues, -0.5)
  assert.equal(shifted[0].start, 0.5)
  assert.equal(shifted[0].end, 1.5)
  assert.equal(shifted[1].start, 2.5)
})

test('playback capability detection distinguishes native from MSE-only', () => {
  const base = {
    canPlayType: () => '',
    mediaSource: false,
    managedMediaSource: false,
    sourceBufferMp4: false,
    sourceBufferWebm: false,
    encryptedMedia: false,
    pictureInPicture: false,
    fullscreen: false,
    requestVideoFrameCallback: false,
  }
  const unsupported = evaluatePlaybackCapabilities(base)
  assert.equal(unsupported.hls, 'unsupported')
  assert.equal(unsupported.mp4, false)
  const mse = evaluatePlaybackCapabilities({ ...base, mediaSource: true, sourceBufferMp4: true, canPlayType: (mime) => (mime.includes('mp4') ? 'probably' : '') })
  assert.equal(mse.mp4, true)
  assert.equal(mse.hls, 'requires-library')
  const native = evaluatePlaybackCapabilities({ ...base, canPlayType: (mime) => (mime.includes('mpegurl') ? 'maybe' : '') })
  assert.equal(native.hls, 'native')
  assert.equal(detectPlaybackCapabilities().mp4, false)
})

test('source classification never calls an iframe native playback', () => {
  const native = classifySource({
    providerId: 'p',
    url: 'https://example.org/video.mp4',
    embedding: 'native',
    authorization: 'INTERNAL_PLAYBACK_ALLOWED',
    license: 'CC BY',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    rightsHolder: 'Example',
    lastSuccessfulPlaybackAt: '2026-12-08T12:00:00.000Z',
    health: 'WORKING',
  })
  assert.equal(native.sourceClass, 'NATIVE_PLAYBACK')
  assert.equal(native.playableInApp, true)
  const iframe = classifySource({
    providerId: 'p',
    url: 'https://example.org/embed/1',
    embedding: 'iframe',
    authorization: 'INTERNAL_PLAYBACK_ALLOWED',
    health: 'WORKING',
  })
  assert.equal(iframe.sourceClass, 'OFFICIAL_EMBED')
  assert.equal(iframe.playableInApp, true)
  const external = classifySource({ providerId: 'p', url: 'https://example.org/embed/1', embedding: 'iframe', authorization: 'EXTERNAL_ONLY' })
  assert.equal(external.sourceClass, 'EXTERNAL_LINK')
  assert.equal(external.playableInApp, false)
  const noEvidence = classifySource({
    providerId: 'p',
    url: 'https://example.org/video.mp4',
    embedding: 'native',
    authorization: 'INTERNAL_PLAYBACK_ALLOWED',
    license: 'CC BY',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    rightsHolder: 'Example',
  })
  assert.equal(noEvidence.sourceClass, 'UNVERIFIED')
  const insecure = classifySource({ providerId: 'p', url: 'http://example.org/video.mp4', embedding: 'native', authorization: 'INTERNAL_PLAYBACK_ALLOWED' })
  assert.equal(insecure.sourceClass, 'UNVERIFIED')
})

test('FFprobe parser keeps native and enhanced quality separate', () => {
  const report = parseFfprobeJson({
    streams: [
      { index: 0, codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080, avg_frame_rate: '24000/1001', bit_rate: '5000000', pix_fmt: 'yuv420p', display_aspect_ratio: '16:9' },
      { index: 1, codec_type: 'audio', codec_name: 'aac', channels: 2, sample_rate: '48000', tags: { language: 'en' }, disposition: { default: 1 } },
      { index: 2, codec_type: 'subtitle', codec_name: 'subrip', tags: { language: 'fr', title: 'French' } },
    ],
    format: { format_name: 'mov,mp4', duration: '10.5' },
  })
  assert.equal(report.valid, true)
  assert.equal(report.video?.width, 1920)
  assert.equal(report.nativeResolution, 'FHD')
  assert.equal(report.enhancedResolution, null)
  assert.equal(report.audioTracks.length, 1)
  assert.equal(report.subtitleTracks.length, 1)
  assert.equal(parseFrameRate('24000/1001')?.toFixed(2), '23.98')
  assert.equal(classifyResolution(3840, 2160), 'UHD')
  assert.equal(classifyResolution(640, 360), 'SD')
  const invalid = parseFfprobeJson({ streams: [] })
  assert.equal(invalid.valid, false)
  assert.equal(invalid.nativeResolution, 'UNKNOWN')
})

test('identity matching rejects conflicts instead of guessing', () => {
  const target = { title: 'The Matrix', year: 1999, type: 'movie', ids: { tmdbId: '603', imdbId: 'tt0133093' } }
  const exact = matchIdentity({ title: 'Matrix', year: 1999, type: 'movie', ids: { tmdbId: '603' } }, target)
  assert.equal(exact.decision, 'EXACT')
  assert.equal(exact.matchedId, 'tmdbId')
  const conflict = matchIdentity({ title: 'The Matrix', year: 1999, type: 'movie', ids: { tmdbId: '604' } }, target)
  assert.equal(conflict.decision, 'REJECT')
  const titleMatch = matchIdentity({ title: 'The  Matrix', year: 1999, type: 'movie', ids: {} }, target)
  assert.equal(titleMatch.decision, 'EXACT')
  const fuzzy = matchIdentity({ title: 'Matrix Reloaded', year: 2003, type: 'movie', ids: {} }, { title: 'The Matrix Reloaded', year: 2003, type: 'movie', ids: {} })
  assert.equal(fuzzy.decision, 'EXACT')
  const typeMismatch = matchIdentity({ title: 'The Matrix', year: 1999, type: 'series', ids: {} }, target)
  assert.equal(typeMismatch.decision, 'REJECT')
  assert.equal(normalizeTitle('Amélie & Co.'), 'amelie and co')
  assert.equal(validateExternalIds({ imdbId: 'bad' }).length, 1)
  assert.equal(validateExternalIds({}).length, 1)
  assert.equal(validateExternalIds({ imdbId: 'tt0133093' }).length, 0)
})

test('registry records require evidence before they are publishable', () => {
  const record = sampleRecord()
  assert.equal(validateRegistryRecord(record).publishable, true)
  const noEvidence = { ...record, lastSuccessfulPlaybackAt: null }
  assert.equal(validateRegistryRecord(noEvidence).publishable, false)
  assert.equal(validateRegistryRecord(noEvidence).issues.includes('WORKING sources require playback evidence'), true)
  const unknown = createRegistryRecord({ ...record, authorization: 'PERMISSION_UNKNOWN', health: 'UNVERIFIED', lastSuccessfulPlaybackAt: null })
  assert.equal(validateRegistryRecord(unknown).publishable, false)
  assert.equal(validateRegistryRecord({ ...record, sourceType: 'external-link', authorization: 'INTERNAL_PLAYBACK_ALLOWED' }).issues.includes('external links must be EXTERNAL_ONLY'), true)
  const broken = mergeHealth(record, 'BROKEN', { failureReason: 'HTTP_ERROR', lastVerifiedAt: '2026-12-08T13:00:00.000Z' })
  assert.equal(broken.health, 'BROKEN')
  assert.equal(broken.lastSuccessfulPlaybackAt, record.lastSuccessfulPlaybackAt)
  assert.equal(broken.failureReason, 'HTTP_ERROR')
  assert.deepEqual(summarizeRegistry([record, broken]), { WORKING: 1, BROKEN: 1, EXPIRED: 0, WRONG_CONTENT: 0, EMBED_ONLY: 0, UNVERIFIED: 0, NO_SOURCE: 0 })
})

test('worker jobs have a strict state machine and safe public view', () => {
  const job = {
    id: 'job-1', kind: 'probe', state: 'queued', input: { mediaRef: 'local:sintel.mp4' }, options: {}, progress: 0,
    createdAt: '2026-12-08T12:00:00.000Z', updatedAt: '2026-12-08T12:00:00.000Z', diagnostics: [],
  }
  assert.equal(validateJob(job).valid, true)
  assert.equal(validateJob({ ...job, kind: 'shell' }).valid, false)
  assert.equal(validateJob({ ...job, progress: 2 }).valid, false)
  const running = transitionJob(job, 'running', { progress: 0.5 })
  assert.equal(running.valid, true)
  assert.equal(running.job?.state, 'running')
  const done = transitionJob(running.job, 'succeeded', { outputRef: 'report.json' })
  assert.equal(done.valid, true)
  assert.equal(done.job?.progress, 1)
  assert.equal(transitionJob(done.job, 'running').valid, false)
  assert.deepEqual(publicJobView(done.job), { id: 'job-1', kind: 'probe', state: 'succeeded', progress: 1, updatedAt: done.job.updatedAt, outputRef: 'report.json' })
})

test('registry audit reads the real CINEMAX catalogue and stays honest', async () => {
  const audit = await buildRegistryAudit([])
  assert.equal(audit.records.length, 26)
  assert.equal(audit.summary.UNVERIFIED, 26)
  assert.equal(audit.validation.filter((entry) => entry.publishable).length, 0)
  const withSintel = await buildRegistryAudit([
    { sourceId: 'src-Sintel', titleId: 'm-45745', verifiedAt: '2026-12-08T12:30:00.000Z', decodedFrames: true, clockAdvanced: true, audioVerified: true },
  ])
  const sintel = withSintel.records.find((record) => record.adapterVersion === 'cinemax-registry/1' && record.contentIdentity.title === 'm-45745')
  assert.equal(sintel?.health, 'WORKING')
  assert.equal(withSintel.validation.find((entry) => entry.sourceId === 'src-Sintel')?.publishable, true)
})

test('real ffprobe worker creates a measured report for a generated file', async (t) => {
  try {
    await execFileAsync('ffmpeg', ['-version'])
    await execFileAsync('ffprobe', ['-version'])
  } catch {
    t.skip('ffmpeg or ffprobe is not installed')
    return
  }
  const directory = await mkdtemp(join(tmpdir(), 'cinemax-probe-'))
  const file = join(directory, 'sample.mp4')
  try {
    await execFileAsync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '1', '-c:v', 'mpeg4', '-c:a', 'aac', '-pix_fmt', 'yuv420p', file], { timeout: 60_000 })
    const report = await probeMediaFile(file)
    assert.equal(report.valid, true)
    assert.equal(report.video?.width, 320)
    assert.equal(report.video?.height, 240)
    assert.equal(report.nativeResolution, 'SD')
    assert.equal(report.audioTracks.length, 1)
    assert.ok((report.durationSeconds ?? 0) > 0.5)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
