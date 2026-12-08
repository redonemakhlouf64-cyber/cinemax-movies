import test from 'node:test'
import assert from 'node:assert/strict'

import { validateRemoteUrl, clampSubtitleOffset, decodeUtf8 } from '../../src/integrations/shared/validation.ts'
import { parseSrt, parseAss, cuesToVtt, convertSubtitle, detectSubtitleFormat, isRtlText, msToVtt } from '../../src/integrations/subtitles/convert.ts'
import { measurementFromFfprobe, honestQualityLabel, bucketForHeight } from '../../src/integrations/quality/measure.ts'
import { capabilityFor, probeKnownProfiles } from '../../src/integrations/playback/capability.ts'
import { checkSourceWith, sniffContainer } from '../../src/integrations/diagnostics/source-health.ts'

test('url validation rejects unsafe shapes', () => {
  assert.equal(validateRemoteUrl('https://archive.org/x.mp4').ok, true)
  assert.equal(validateRemoteUrl('http://archive.org/x.mp4').ok, false)
  assert.equal(validateRemoteUrl('https://localhost/x.mp4').ok, false)
  assert.equal(validateRemoteUrl('https://127.0.0.1/x.mp4').ok, false)
  assert.equal(validateRemoteUrl('https://169.254.169.254/latest').ok, false)
  assert.equal(validateRemoteUrl('https://user:pass@archive.org/x.mp4').ok, false)
  assert.equal(validateRemoteUrl('not a url').ok, false)
  assert.equal(validateRemoteUrl('javascript:alert(1)').ok, false)
})

test('utf-8 decoding is strict', () => {
  assert.equal(decodeUtf8(new TextEncoder().encode('مرحبا')).ok, true)
  assert.equal(decodeUtf8(new Uint8Array([0xff, 0xfe, 0x41])).ok, false)
})

test('srt parses and converts to webvtt', () => {
  const srt = [
    '1',
    '00:00:01,250 --> 00:00:04,000',
    'Hello <world> & goodbye',
    '',
    '2',
    '00:00:05,000 --> 00:00:06,500',
    'Line one',
    'Line two',
    '',
  ].join('\n')
  assert.equal(detectSubtitleFormat(srt), 'srt')
  const { cues, diagnostics } = parseSrt(srt)
  assert.equal(cues.length, 2)
  assert.equal(diagnostics.length, 0)
  const { vtt, rtl } = cuesToVtt(cues)
  assert.equal(rtl, false)
  assert.match(vtt, /^WEBVTT\n\n00:00:01\.250 --> 00:00:04\.000\nHello &lt;world&gt; &amp; goodbye/)
  assert.match(vtt, /00:00:05\.000 --> 00:00:06\.500\nLine one\nLine two/)
})

test('srt rejects inverted and malformed cues', () => {
  const bad = '1\n00:00:05,000 --> 00:00:04,000\nnope\n'
  const parsed = parseSrt(bad)
  assert.equal(parsed.cues.length, 0)
  assert.ok(parsed.diagnostics.length > 0)
})

test('ass parses format columns and strips override tags', () => {
  const ass = [
    '[Script Info]',
    'Title: test',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    'Dialogue: 0,0:00:02.00,0:00:05.50,Default,,0,0,0,,{\\an8}Hello,\\Nworld',
    '',
  ].join('\n')
  assert.equal(detectSubtitleFormat(ass), 'ass')
  const { cues } = parseAss(ass)
  assert.equal(cues.length, 1)
  assert.equal(cues[0].startMs, 2000)
  assert.equal(cues[0].endMs, 5500)
  assert.equal(cues[0].text, 'Hello,\nworld')
})

test('rtl detection covers arabic and hebrew', () => {
  assert.equal(isRtlText('مرحبا بالعالم'), true)
  assert.equal(isRtlText('שלום'), true)
  assert.equal(isRtlText('hello'), false)
})

test('offset is clamped so a bad record cannot shift a film', () => {
  assert.equal(clampSubtitleOffset(999999), 30000)
  assert.equal(clampSubtitleOffset(-999999), -30000)
  assert.equal(clampSubtitleOffset(Number.NaN), 0)
  const srt = '1\n00:00:01,000 --> 00:00:02,000\nhi\n'
  const shifted = convertSubtitle(srt, { offsetMs: 500 })
  assert.equal(shifted.cues[0].startMs, 1000)
  assert.match(shifted.vtt, /00:00:01\.500 --> 00:00:02\.500/)
})

test('negative offset never produces a negative timestamp', () => {
  const srt = '1\n00:00:00,500 --> 00:00:01,000\nhi\n'
  const out = convertSubtitle(srt, { offsetMs: -5000 })
  assert.match(out.vtt, /00:00:00\.000 --> 00:00:00\.001/)
})

test('unknown format is a diagnostic, not a crash', () => {
  const out = convertSubtitle('just some text')
  assert.equal(out.error, true)
  assert.equal(out.diagnostics[0].code, 'SUBTITLE_ERROR')
})

test('millisecond formatting', () => {
  assert.equal(msToVtt(0), '00:00:00.000')
  assert.equal(msToVtt(3723004), '01:02:03.004')
})

test('ffprobe measurement derives bucket from pixels only', () => {
  const doc = {
    streams: [
      { codec_type: 'video', codec_name: 'h264', width: 1280, height: 720, avg_frame_rate: '24000/1001' },
      { codec_type: 'audio', codec_name: 'aac' },
    ],
    format: { duration: '888.06', bit_rate: '697000' },
  }
  const result = measurementFromFfprobe(doc)
  assert.equal(result.ok, true)
  assert.equal(result.value.bucket, 'HD')
  assert.equal(result.value.measured, true)
  assert.equal(result.value.frameRate, 23.976)
  assert.deepEqual(result.value.audioCodecs, ['aac'])

  assert.equal(bucketForHeight(480), 'SD')
  assert.equal(bucketForHeight(1080), 'FHD')
  assert.equal(bucketForHeight(2160), 'UHD')
  assert.equal(bucketForHeight(null), 'UNKNOWN')
})

test('a provider claim can never exceed the measurement', () => {
  const measured = measurementFromFfprobe({
    streams: [{ codec_type: 'video', codec_name: 'h264', width: 854, height: 480 }],
  })
  assert.equal(measured.ok, true)
  assert.equal(honestQualityLabel('1080p', measured.value), 'SD')
  assert.equal(honestQualityLabel(null, measured.value), 'SD')

  const unmeasured = { width: null, height: null, bucket: 'UNKNOWN', videoCodec: null, audioCodecs: [], frameRate: null, bitRate: null, durationSeconds: null, measured: false }
  assert.equal(honestQualityLabel('4k', unmeasured), 'UNKNOWN')
})

test('ffprobe without a video stream fails honestly', () => {
  const result = measurementFromFfprobe({ streams: [{ codec_type: 'audio', codec_name: 'aac' }] })
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics[0].code, 'NO_VIDEO_FRAMES')
})

test('capability never fabricates support', () => {
  assert.equal(capabilityFor(() => 'probably', 'video/mp4', 'avc1.42E01E'), 'supported')
  assert.equal(capabilityFor(() => 'maybe', 'video/mp4'), 'supported')
  assert.equal(capabilityFor(() => '', 'video/mp4'), 'unsupported')
  assert.equal(capabilityFor(() => '', 'not-a-mime'), 'unknown')
  assert.equal(capabilityFor(() => { throw new Error('boom') }, 'video/mp4'), 'unknown')
  assert.equal(probeKnownProfiles(() => 'probably').length, 4)
})

test('container sniffing', () => {
  const mp4 = new Uint8Array([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
  assert.equal(sniffContainer(mp4), 'mp4')
  const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x77, 0x65, 0x62, 0x6d])
  assert.equal(sniffContainer(webm), 'webm')
  assert.equal(sniffContainer(new Uint8Array([1, 2, 3])), 'unknown')
})

const mp4Head = new Uint8Array([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])

test('health: 404 is expired, not broken', async () => {
  const fake = async () => new Response('missing', { status: 404 })
  const result = await checkSourceWith(fake, { id: 'a', url: 'https://archive.org/a.mp4', kind: 'native-video' })
  assert.equal(result.ok, true)
  assert.equal(result.value.health, 'EXPIRED')
})

test('health: 200 html is broken, never working', async () => {
  const fake = async () => new Response('<html>consent</html>', { status: 200, headers: { 'content-type': 'text/html' } })
  const result = await checkSourceWith(fake, { id: 'b', url: 'https://example.org/b', kind: 'native-video' })
  assert.equal(result.value.health, 'BROKEN')
  assert.equal(result.value.diagnostics[0].code, 'WRONG_CONTENT')
})

test('health: 403 is unverified, not working', async () => {
  const fake = async () => new Response('nope', { status: 403 })
  const result = await checkSourceWith(fake, { id: 'c', url: 'https://example.org/c.mp4', kind: 'native-video' })
  assert.equal(result.value.health, 'UNVERIFIED')
})

test('health: ranged mp4 is working at stage 6, identity still secondary', async () => {
  const fake = async () => new Response(mp4Head, {
    status: 206,
    headers: { 'content-type': 'video/mp4', 'content-range': 'bytes 0-11/1000' },
  })
  const result = await checkSourceWith(fake, { id: 'd', url: 'https://archive.org/d.mp4', kind: 'native-video' })
  assert.equal(result.value.health, 'WORKING')
  assert.equal(result.value.stageReached, 6)
  assert.match(result.value.diagnostics[0].message, /VERIFIED_WITH_SECONDARY_SOURCE/)
})

test('health: embed stays embed-only', async () => {
  const result = await checkSourceWith(async () => { throw new Error('should not fetch') }, {
    id: 'e', url: 'https://example.org/embed/1', kind: 'embed',
  })
  assert.equal(result.value.health, 'EMBED_ONLY')
})

test('health: invalid url never hits the network', async () => {
  let called = false
  const result = await checkSourceWith(async () => { called = true; return new Response('', { status: 200 }) }, {
    id: 'f', url: 'http://localhost/x.mp4', kind: 'native-video',
  })
  assert.equal(called, false)
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics[0].code, 'VALIDATION_ERROR')
})

test('health: timeout is reported as timeout', async () => {
  const hanging = (_url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
  })
  const result = await checkSourceWith(hanging, { id: 'g', url: 'https://example.org/slow.mp4', kind: 'native-video' }, { timeoutMs: 250 })
  assert.equal(result.value.health, 'UNVERIFIED')
  assert.equal(result.value.diagnostics[0].code, 'NETWORK_TIMEOUT')
})
