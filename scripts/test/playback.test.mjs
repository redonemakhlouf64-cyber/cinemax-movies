/**
 * Unit tests for the isolated playback-intelligence modules.
 * Run: npm run test:units
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  classifyResolution,
  claimedHeight,
  compareResolutionClaim,
  formatBitrate,
  formatResolution,
  resolutionFromRendition,
  resolutionFromVideoElement,
  tierForShortSide,
  trackResolutionChange,
} from '../../src/services/playback/resolution.ts'
import {
  buildQualityOptions,
  describeQualityOption,
  nextQualityOption,
  positionAfterQualitySwitch,
  resolveQualitySelection,
} from '../../src/services/playback/quality.ts'
import {
  audioPreferenceValue,
  audioTrackSummary,
  canSwitchAudioTrack,
  describeAudioTrack,
  nextAudioTrack,
  normalizeAudioTracks,
  resolveAudioTrack,
  shouldShowAudioSelector,
} from '../../src/services/playback/audio-tracks.ts'
import {
  findActiveCue,
  isRtlSubtitleLanguage,
  sanitizeCueText,
  selectSubtitleTrack,
  shiftCues,
  subtitleDirection,
  subtitleLanguageName,
  usableSubtitleTracks,
  validateSubtitleTrack,
  validateVtt,
} from '../../src/services/playback/subtitles.ts'
import {
  createProgressEntry,
  formatProgressTime,
  isNearEnd,
  parseProgressMap,
  progressKey,
  resumeDecision,
  sanitizeProgressEntry,
  shouldPersistProgress,
  shouldWriteProgress,
} from '../../src/services/playback/progress.ts'
import {
  episodeLabel,
  episodeProgressKey,
  episodeWatchPath,
  flattenEpisodes,
  getAdjacentEpisodes,
  getAutoplayTarget,
  locateEpisode,
  missingEpisodeFields,
  seasonNumbers,
  sortSeasons,
} from '../../src/services/playback/episode-navigation.ts'

// ── Resolution ───────────────────────────────────────────────────────────────

test('classifies real landscape dimensions into the allowed tiers', () => {
  assert.equal(classifyResolution(3840, 2160).label, '2160p')
  assert.equal(classifyResolution(3840, 2160).tier, 'uhd')
  assert.equal(classifyResolution(2560, 1440).label, '1440p')
  assert.equal(classifyResolution(1920, 1080).label, '1080p')
  assert.equal(classifyResolution(1280, 720).label, '720p')
  assert.equal(classifyResolution(720, 480).label, 'SD')
})

test('classifies portrait video by its short side', () => {
  const portrait = classifyResolution(1080, 1920)
  assert.equal(portrait.label, '1080p')
  assert.equal(portrait.orientation, 'portrait')
  assert.equal(portrait.shortSide, 1080)
})

test('classifies cinematic scope frames by nominal tier, not short side alone', () => {
  const scope = classifyResolution(1920, 818)
  assert.equal(scope.label, '1080p')
  assert.equal(scope.nominalHeight, 1080)
  assert.equal(scope.shortSide, 818)
  assert.equal(classifyResolution(2560, 1080).label, '1080p')
  assert.equal(classifyResolution(3840, 1600).label, '2160p')
})

test('does not invent dimensions for unavailable or invalid measurements', () => {
  for (const [width, height] of [[0, 0], [null, 1080], [Number.NaN, 720], [-1, 1080], [20000, 20000]]) {
    const info = classifyResolution(width, height)
    assert.equal(info.isKnown, false)
    assert.equal(info.label, 'Unknown')
    assert.equal(info.width, null)
  }
  assert.equal(resolutionFromVideoElement(null).isKnown, false)
  assert.equal(resolutionFromVideoElement({ videoWidth: 0, videoHeight: 0 }).isKnown, false)
})

test('reads real video element dimensions', () => {
  const info = resolutionFromVideoElement({ videoWidth: 1920, videoHeight: 1080 })
  assert.equal(info.label, '1080p')
  assert.equal(info.source, 'measured')
})

test('reads renditions without guessing missing fields', () => {
  const rendition = resolutionFromRendition({ width: 2560, height: 1440, bitrate: 8_000_000, codec: 'avc1.640032' })
  assert.equal(rendition.label, '1440p')
  assert.equal(rendition.source, 'manifest')
  assert.equal(rendition.bitrate, 8_000_000)
  assert.equal(rendition.codec, 'avc1.640032')
  const unknown = resolutionFromRendition({})
  assert.equal(unknown.isKnown, false)
  assert.equal(unknown.bitrate, null)
})

test('tier thresholds are explicit and stable', () => {
  assert.equal(tierForShortSide(2160), 'uhd')
  assert.equal(tierForShortSide(1440), 'qhd')
  assert.equal(tierForShortSide(1080), 'full-hd')
  assert.equal(tierForShortSide(720), 'hd')
  assert.equal(tierForShortSide(480), 'sd')
  assert.equal(tierForShortSide(null), 'unknown')
})

test('claimedHeight understands labels but not guesses', () => {
  assert.equal(claimedHeight('4K-HD'), 2160)
  assert.equal(claimedHeight('UHD'), 2160)
  assert.equal(claimedHeight('2K'), 1440)
  assert.equal(claimedHeight('Full HD'), 1080)
  assert.equal(claimedHeight('HD'), 720)
  assert.equal(claimedHeight('SD'), 480)
  assert.equal(claimedHeight('remastered'), null)
  assert.equal(claimedHeight(null), null)
})

test('compares a 4K label with a real 1080p measurement without calling it native', () => {
  const measured = classifyResolution(1920, 1080)
  const comparison = compareResolutionClaim('4K-HD', measured)
  assert.equal(comparison.verdict, 'claim-exceeds-measurement')
  assert.equal(comparison.nativeStatus, 'mismatch-claim-high')
  assert.equal(comparison.claimedHeight, 2160)
  assert.equal(comparison.measuredHeight, 1080)
})

test('a matching claim is verified-matching, never a native-production claim', () => {
  const comparison = compareResolutionClaim('2160p', classifyResolution(3840, 2160))
  assert.equal(comparison.verdict, 'match')
  assert.equal(comparison.nativeStatus, 'verified-matching')
})

test('unknown measurements or claims stay unknown', () => {
  assert.equal(compareResolutionClaim(null, classifyResolution(1920, 1080)).verdict, 'unknown')
  assert.equal(compareResolutionClaim('4K', classifyResolution(0, 0)).verdict, 'unknown')
})

test('tracks adaptive resolution changes', () => {
  const first = classifyResolution(1280, 720)
  const second = classifyResolution(1920, 1080)
  const change = trackResolutionChange(first, second)
  assert.equal(change.changed, true)
  assert.equal(change.previousHeight, 720)
  assert.equal(change.currentHeight, 1080)
  assert.equal(trackResolutionChange(second, second).changed, false)
})

test('formats resolution and bitrate without fabricating values', () => {
  assert.equal(formatResolution(classifyResolution(1920, 1080)), '1080p')
  assert.equal(formatResolution(classifyResolution(1920, 1080), { dimensions: true }), '1080p (1920×1080)')
  assert.equal(formatResolution(classifyResolution(0, 0)), 'Unknown resolution')
  assert.equal(formatBitrate(6_000_000), '6.0 Mbps')
  assert.equal(formatBitrate(128_000), '128 kbps')
  assert.equal(formatBitrate(null), '—')
})

// ── Quality options ──────────────────────────────────────────────────────────

test('builds a real highest-first quality ladder', () => {
  const options = buildQualityOptions([
    { id: 'a', width: 1280, height: 720, bitrate: 2_000_000 },
    { id: 'b', width: 1920, height: 1080, bitrate: 4_500_000 },
    { id: 'c', width: 3840, height: 2160, bitrate: 15_000_000 },
  ])
  assert.deepEqual(options.map((option) => option.label), ['2160p', '1080p', '720p'])
  assert.equal(options[0].id, 'c')
})

test('offers Auto only for an adaptive source with multiple renditions', () => {
  const ladder = buildQualityOptions(
    [
      { width: 1280, height: 720 },
      { width: 1920, height: 1080 },
    ],
    { adaptive: true },
  )
  assert.equal(ladder[0].isAuto, true)
  assert.equal(ladder.length, 3)
  const single = buildQualityOptions([{ width: 1920, height: 1080 }], { adaptive: true })
  assert.equal(single.some((option) => option.isAuto), false)
  assert.equal(single.length, 1)
})

test('deduplicates heights and keeps the highest bitrate', () => {
  const options = buildQualityOptions([
    { width: 1920, height: 1080, bitrate: 3_000_000 },
    { width: 1920, height: 1080, bitrate: 6_000_000 },
  ])
  assert.equal(options.length, 1)
  assert.equal(options[0].bitrate, 6_000_000)
})

test('drops renditions with no real dimensions', () => {
  assert.deepEqual(buildQualityOptions([{}, { width: 0, height: 0 }]), [])
  assert.deepEqual(buildQualityOptions(null), [])
})

test('resolves saved preferences without inventing a quality', () => {
  const options = buildQualityOptions(
    [
      { id: '720', width: 1280, height: 720 },
      { id: '1080', width: 1920, height: 1080 },
    ],
    { adaptive: true },
  )
  assert.equal(resolveQualitySelection(options, '1080')?.id, '1080')
  assert.equal(resolveQualitySelection(options, 'auto')?.isAuto, true)
  assert.equal(resolveQualitySelection(options, 'missing')?.isAuto, true)
  assert.equal(resolveQualitySelection([], 'auto'), null)
})

test('cycles quality options in both directions', () => {
  const options = buildQualityOptions([
    { id: 'a', width: 1280, height: 720 },
    { id: 'b', width: 1920, height: 1080 },
  ])
  assert.equal(nextQualityOption(options, 'b', 1)?.id, 'a')
  assert.equal(nextQualityOption(options, 'a', -1)?.id, 'b')
  assert.equal(nextQualityOption(options, 'missing', 1)?.id, 'b')
})

test('preserves position when switching quality', () => {
  assert.equal(positionAfterQualitySwitch(1234, 5400), 1234)
  assert.equal(positionAfterQualitySwitch(6000, 5400), 5400)
  assert.equal(positionAfterQualitySwitch(-5, 5400), 0)
  assert.equal(positionAfterQualitySwitch(30, 0), 30)
})

test('describes a quality option from real fields only', () => {
  const option = buildQualityOptions([{ id: 'x', width: 1920, height: 1080, bitrate: 4_000_000, codec: 'avc1' }])[0]
  assert.match(describeQualityOption(option), /1080p/)
  assert.match(describeQualityOption(option), /4\.0 Mbps/)
  assert.equal(describeQualityOption(null), 'No quality options')
})

// ── Audio ────────────────────────────────────────────────────────────────────

const audio = (overrides = {}) => ({
  id: 'en',
  language: 'en',
  label: 'English',
  url: 'https://media.example/audio-en.m4a',
  ...overrides,
})

test('a switchable audio track needs a real handle', () => {
  assert.equal(canSwitchAudioTrack(audio()), true)
  assert.equal(canSwitchAudioTrack(audio({ url: undefined, hlsTrackId: 'audio-en' })), true)
  assert.equal(canSwitchAudioTrack(audio({ url: 'http://insecure.example/a.m4a' })), false)
  assert.equal(canSwitchAudioTrack(audio({ url: undefined })), false)
})

test('never exposes metadata-only tracks as selectable', () => {
  const metadataOnly = [
    { id: 'en', language: 'en', label: 'English' },
    { id: 'fr', language: 'fr', label: 'French' },
  ]
  assert.deepEqual(normalizeAudioTracks(metadataOnly), [])
  assert.equal(shouldShowAudioSelector(metadataOnly), false)
  assert.equal(normalizeAudioTracks(metadataOnly, { includeMetadataOnly: true }).length, 2)
})

test('deduplicates and orders real audio tracks', () => {
  const tracks = normalizeAudioTracks([
    audio({ id: 'fr', language: 'fr', label: 'French' }),
    audio({ id: 'en', language: 'en', label: 'English' }),
    audio({ id: 'en', language: 'en', label: 'Duplicate' }),
    audio({ id: '', language: 'de', label: 'Broken' }),
  ])
  assert.deepEqual(tracks.map((track) => track.id), ['en', 'fr'])
})

test('shows the selector only with at least two real tracks', () => {
  assert.equal(shouldShowAudioSelector([audio()]), false)
  assert.equal(shouldShowAudioSelector([audio(), audio({ id: 'fr', language: 'fr', label: 'French' })]), true)
  assert.equal(shouldShowAudioSelector([]), false)
})

test('resolves saved audio preference with a publisher-default fallback', () => {
  const tracks = [
    audio({ id: 'en', language: 'en', label: 'English', default: true }),
    audio({ id: 'fr', language: 'fr', label: 'French' }),
  ]
  assert.equal(resolveAudioTrack(tracks, 'original')?.id, 'en')
  assert.equal(resolveAudioTrack(tracks, 'fr')?.id, 'fr')
  assert.equal(resolveAudioTrack(tracks, 'de')?.id, 'en')
  assert.equal(resolveAudioTrack([], 'fr'), null)
  assert.equal(audioPreferenceValue(resolveAudioTrack(tracks, 'fr')), 'fr')
  assert.equal(audioPreferenceValue(resolveAudioTrack(tracks, 'original')), 'original')
})

test('cycles audio tracks and describes them', () => {
  const tracks = [
    audio({ id: 'en', language: 'en', label: 'English', codec: 'aac', channels: 2 }),
    audio({ id: 'ar', language: 'ar', label: 'Arabic' }),
  ]
  assert.equal(nextAudioTrack(tracks, 'en', 1)?.id, 'ar')
  assert.equal(nextAudioTrack(tracks, 'ar', 1)?.id, 'en')
  assert.match(describeAudioTrack(resolveAudioTrack(tracks, 'ar')), /Arabic/)
  assert.equal(describeAudioTrack(null), 'No selectable audio track')
  assert.equal(audioTrackSummary([]), 'No audio-track metadata')
  assert.equal(audioTrackSummary([audio()]), 'One publisher audio track')
  assert.equal(audioTrackSummary(tracks), '2 selectable audio tracks')
})

// ── Subtitles ────────────────────────────────────────────────────────────────

const VTT = `WEBVTT

NOTE generated for tests

intro
00:00:01.000 --> 00:00:03.500
Hello <i>world</i> &amp; friends

00:00:04.000 --> 00:00:06.000
<b>Second</b> line
continues here`

test('validates a real WebVTT document and preserves timing', () => {
  const result = validateVtt(VTT)
  assert.equal(result.valid, true)
  assert.equal(result.cueCount, 2)
  assert.equal(result.cues[0].start, 1)
  assert.equal(result.cues[0].end, 3.5)
  assert.equal(result.cues[0].text, 'Hello world & friends')
  assert.equal(result.cues[1].text, 'Second line\ncontinues here')
  assert.equal(result.duration, 6)
})

test('rejects empty, headerless, and malformed subtitle files', () => {
  assert.equal(validateVtt('').valid, false)
  assert.equal(validateVtt(null).valid, false)
  assert.equal(validateVtt('00:00:01.000 --> 00:00:02.000\nHello').errors[0], 'Missing WEBVTT signature')
  const backwards = validateVtt('WEBVTT\n\n00:00:05.000 --> 00:00:02.000\nBackwards')
  assert.equal(backwards.valid, false)
  assert.match(backwards.errors.join(' '), /malformed|No usable cues/)
  const badStamp = validateVtt('WEBVTT\n\n00:99:01.000 --> 00:00:62.000\nBad')
  assert.equal(badStamp.valid, false)
})

test('RTL detection covers Arabic and honours explicit metadata', () => {
  assert.equal(isRtlSubtitleLanguage('ar'), true)
  assert.equal(isRtlSubtitleLanguage('ar-SA'), true)
  assert.equal(isRtlSubtitleLanguage('en'), false)
  assert.equal(isRtlSubtitleLanguage('ar', false), false)
  assert.equal(subtitleDirection({ language: 'ar', rtl: true }), 'rtl')
  assert.equal(subtitleDirection({ language: 'en' }), 'ltr')
})

test('sanitises cue markup and entities', () => {
  assert.equal(sanitizeCueText('<v Speaker>Hi</v> <b>there</b>'), 'Hi there')
  assert.equal(sanitizeCueText('A<br>B &lt;tag&gt; &#39;ok&#39;'), "A\nB <tag> 'ok'")
})

test('shifts cues for subtitle delay without mutating the source', () => {
  const cues = [{ start: 1, end: 2, text: 'a' }]
  const shifted = shiftCues(cues, 0.5)
  assert.deepEqual(shifted, [{ start: 1.5, end: 2.5, text: 'a' }])
  assert.deepEqual(cues, [{ start: 1, end: 2, text: 'a' }])
})

test('finds active cues at boundaries', () => {
  const cues = [
    { start: 1, end: 2, text: 'a' },
    { start: 3, end: 4, text: 'b' },
  ]
  assert.equal(findActiveCue(cues, 0.5), null)
  assert.equal(findActiveCue(cues, 1)?.text, 'a')
  assert.equal(findActiveCue(cues, 2)?.text, 'a')
  assert.equal(findActiveCue(cues, 2.5), null)
  assert.equal(findActiveCue(cues, 3.5)?.text, 'b')
})

function subtitle(overrides = {}) {
  return {
    id: 'ar',
    language: 'ar',
    label: 'العربية',
    format: 'vtt',
    kind: 'subtitles',
    url: 'subtitles/ar.vtt',
    source: 'authorized',
    license: 'CC0',
    verified: true,
    ...overrides,
  }
}

test('filters unverified, non-VTT, unsafe, or unlicensed subtitle tracks', () => {
  assert.equal(validateSubtitleTrack(subtitle()).usable, true)
  assert.equal(validateSubtitleTrack(subtitle({ verified: false })).usable, false)
  assert.equal(validateSubtitleTrack(subtitle({ format: 'srt' })).usable, false)
  assert.equal(validateSubtitleTrack(subtitle({ url: 'javascript:alert(1)' })).usable, false)
  assert.equal(validateSubtitleTrack(subtitle({ url: 'http://insecure.example/a.vtt' })).usable, false)
  assert.equal(validateSubtitleTrack(subtitle({ license: '' })).usable, false)
  assert.equal(validateSubtitleTrack(null).usable, false)
  assert.equal(usableSubtitleTracks([subtitle(), subtitle({ verified: false })]).length, 1)
})

test('selects a real subtitle track and falls back safely', () => {
  const tracks = [subtitle(), subtitle({ id: 'en', language: 'en', label: 'English' })]
  assert.equal(selectSubtitleTrack(tracks, { enabled: false, language: 'ar' }), null)
  assert.equal(selectSubtitleTrack(tracks, { enabled: true, language: 'ar' })?.id, 'ar')
  assert.equal(selectSubtitleTrack(tracks, { enabled: true, language: 'fr' })?.id, 'en')
  assert.equal(selectSubtitleTrack([], { enabled: true, language: 'ar' }), null)
  assert.equal(subtitleLanguageName('fr'), 'Français')
  assert.equal(subtitleLanguageName('xx'), 'xx')
})

// ── Progress ─────────────────────────────────────────────────────────────────

function progress(overrides = {}) {
  return {
    titleId: 'm-1',
    sourceId: 's-1',
    title: 'Film',
    type: 'movie',
    position: 600,
    duration: 5400,
    updatedAt: '2026-12-05T12:00:00.000Z',
    completed: false,
    ...overrides,
  }
}

test('only meaningful positions are persisted', () => {
  assert.equal(shouldPersistProgress(2, 5400), false)
  assert.equal(shouldPersistProgress(600, 5400), true)
  assert.equal(shouldPersistProgress(5300, 5400), false, 'near-end progress is not a meaningful resume point')
  assert.equal(shouldPersistProgress(600, 5400, true), false, 'completion is not a resume point')
  assert.equal(shouldPersistProgress(600, 0), true, 'position can be kept when duration is not yet known')
})

test('decides resume vs start over', () => {
  assert.deepEqual(resumeDecision(null).action, 'start-over')
  assert.equal(resumeDecision(progress({ position: 5 })).reason, 'early')
  assert.equal(resumeDecision(progress({ position: 600 })).action, 'resume')
  assert.equal(resumeDecision(progress({ position: 600 })).remainingSeconds, 4800)
  assert.equal(resumeDecision(progress({ position: 5400 })).reason, 'near-end')
  assert.equal(resumeDecision(progress({ completed: true })).reason, 'completed')
  assert.equal(isNearEnd(600, 5400), false)
  assert.equal(isNearEnd(5400, 5400), true)
})

test('sanitises stored progress and clamps position to duration', () => {
  assert.equal(sanitizeProgressEntry(null), null)
  assert.equal(sanitizeProgressEntry(progress({ titleId: '' })), null)
  assert.equal(sanitizeProgressEntry(progress({ position: -1 })), null)
  assert.equal(sanitizeProgressEntry(progress({ updatedAt: 'not a date' })), null)
  const clamped = sanitizeProgressEntry(progress({ position: 8000, duration: 5400 }))
  assert.equal(clamped?.position, 5400)
  const withoutUnknown = sanitizeProgressEntry({ ...progress(), injected: 'x' })
  assert.equal('injected' in (withoutUnknown ?? {}), false)
  assert.equal(sanitizeProgressEntry(progress({ poster: 'javascript:alert(1)' }))?.poster, undefined)
})

test('creates progress entries only from valid identifiers', () => {
  const entry = createProgressEntry({
    titleId: 'm-1',
    sourceId: 's-1',
    title: 'Film',
    type: 'movie',
    position: 300,
    duration: 5400,
    now: new Date('2026-12-05T12:00:00Z'),
  })
  assert.equal(entry?.updatedAt, '2026-12-05T12:00:00.000Z')
  assert.equal(entry?.position, 300)
  assert.equal(
    createProgressEntry({ titleId: '', sourceId: 's', title: 'x', type: 'movie', position: 1 }),
    null,
  )
})

test('progress keys separate movie and episode state', () => {
  assert.equal(progressKey('t-1', 's-1'), 't-1:s-1')
  assert.equal(progressKey('t-1', 's-1', 'e-1'), 't-1:s-1:e-1')
})

test('throttles writes while preserving seeks and forced saves', () => {
  assert.equal(shouldWriteProgress(100, 110, null, 1_000), true)
  assert.equal(shouldWriteProgress(100, 110, 1_000, 2_000), false)
  assert.equal(shouldWriteProgress(100, 110, 1_000, 6_000), true)
  assert.equal(shouldWriteProgress(100, 200, 1_000, 2_000), true, 'significant seek writes immediately')
  assert.equal(shouldWriteProgress(100, 110, 1_000, 2_000, { force: true }), true)
  assert.equal(shouldWriteProgress(100, Number.NaN, 1_000, 2_000), false)
})

test('parses a local progress map without trusting corrupted data', () => {
  const raw = JSON.stringify({
    good: progress(),
    bad: progress({ titleId: '' }),
    wrong: { hello: 'world' },
  })
  const parsed = parseProgressMap(raw)
  assert.deepEqual(Object.keys(parsed), ['good'])
  assert.deepEqual(parseProgressMap('{not json'), {})
  assert.deepEqual(parseProgressMap(null), {})
})

test('formats progress time', () => {
  assert.equal(formatProgressTime(65), '1:05')
  assert.equal(formatProgressTime(3665), '1:01:05')
  assert.equal(formatProgressTime(-1), '0:00')
  assert.equal(formatProgressTime(null), '0:00')
})

// ── Episode navigation ───────────────────────────────────────────────────────

const seasons = [
  { season: 1, episodes: [{ id: 'e1', number: 1, title: 'One' }, { id: 'e2', number: 2, title: 'Two' }] },
  { season: 2, episodes: [{ id: 'e3', number: 1, title: 'Three' }] },
]

test('sorts and flattens real episode data in order', () => {
  const inverted = [seasons[1], seasons[0]]
  assert.deepEqual(sortSeasons(inverted).map((season) => season.season), [1, 2])
  assert.deepEqual(flattenEpisodes(inverted).map((ref) => ref.episode.id), ['e1', 'e2', 'e3'])
  assert.deepEqual(seasonNumbers(inverted), [1, 2])
})

test('locates episodes by id or number', () => {
  assert.equal(locateEpisode(seasons, { season: 1, episodeId: 'e2' })?.episode.title, 'Two')
  assert.equal(locateEpisode(seasons, { season: 2, episodeNumber: 1 })?.episode.id, 'e3')
  assert.equal(locateEpisode(seasons, { season: 3, episodeId: 'x' }), null)
  assert.equal(locateEpisode(seasons, { season: 1, episodeNumber: 99 }), null)
})

test('navigates previous/next across season boundaries', () => {
  const current = locateEpisode(seasons, { season: 1, episodeId: 'e2' })
  const adjacent = getAdjacentEpisodes(seasons, current)
  assert.equal(adjacent.previous?.episode.id, 'e1')
  assert.equal(adjacent.next?.episode.id, 'e3')
  assert.equal(getAdjacentEpisodes(seasons, locateEpisode(seasons, { season: 1, episodeId: 'e1' })).previous, null)
  assert.equal(getAdjacentEpisodes(seasons, locateEpisode(seasons, { season: 2, episodeId: 'e3' })).next, null)
  assert.deepEqual(getAdjacentEpisodes(seasons, null), { previous: null, next: null })
})

test('autoplay requires explicit opt-in and a playable episode', () => {
  const current = locateEpisode(seasons, { season: 1, episodeId: 'e1' })
  const playable = (episode) => episode.id === 'e3'
  assert.equal(getAutoplayTarget(seasons, current, { enabled: false, isPlayable: playable }), null)
  assert.equal(getAutoplayTarget(seasons, current, { enabled: true, isPlayable: playable })?.episode.id, 'e3')
  assert.equal(getAutoplayTarget(seasons, current, { enabled: true, isPlayable: () => false }), null)
})

test('builds episode watch paths without inventing numbers', () => {
  assert.equal(
    episodeWatchPath('t-1', { season: 2, episode: { id: 'e3', number: 4, title: 'Four' } }),
    '/watch/t-1/season/2/episode/4',
  )
  const special = { season: 0, episode: { id: 'tt0715971', title: 'Special' } }
  assert.equal(episodeWatchPath('t-9', special), '/watch/t-9/season/0/episode/tt0715971')
  assert.equal(locateEpisode([{ season: 0, episodes: [special.episode] }], { season: 0, episodeId: 'tt0715971' })?.episode.id, 'tt0715971')
})

test('keeps movie and episode progress separate and preserves episode identity', () => {
  const movie = createProgressEntry({
    titleId: 'm-1',
    sourceId: 'src-1',
    title: 'Film',
    type: 'movie',
    position: 300,
    duration: 5400,
  })
  const episode = createProgressEntry({
    titleId: 't-1',
    sourceId: 'src-1:e-1',
    title: 'Series',
    type: 'series',
    position: 120,
    duration: 1800,
    episodeId: 'e-1',
    episodeLabel: 'S1E01',
    seasonNumber: 1,
    episodeNumber: 1,
    episodeTitle: 'Pilot',
  })
  assert.equal(movie?.seasonNumber, undefined)
  assert.equal(movie?.episodeId, undefined)
  assert.equal(episode?.episodeId, 'e-1')
  assert.equal(episode?.episodeLabel, 'S1E01')
  assert.equal(episode?.seasonNumber, 1)
  assert.equal(episode?.episodeNumber, 1)
  assert.equal(episode?.episodeTitle, 'Pilot')
  assert.equal(progressKey('t-1', episode?.sourceId ?? ''), 't-1:src-1:e-1')
  const roundTrip = sanitizeProgressEntry(episode)
  assert.equal(roundTrip?.episodeNumber, 1)
  assert.equal(roundTrip?.episodeTitle, 'Pilot')
  assert.equal(sanitizeProgressEntry({ ...episode, seasonNumber: -1 })?.seasonNumber, undefined)
})

test('labels episodes and reports missing metadata instead of inventing it', () => {
  assert.equal(episodeLabel({ id: 'e1', number: 1, title: 'One' }, 5), 'S5E01')
  assert.equal(episodeLabel({ id: 'e0', number: 0, title: 'Pre-show' }, 1), 'S1E00')
  assert.equal(episodeLabel({ id: 'e1', title: 'One' }), '—')
  assert.equal(episodeProgressKey('t-1', { season: 2, index: 0, episode: { id: 'e3', title: 'Three' } }), 't-1:2:e3')
  const missing = missingEpisodeFields({ id: 'e1', title: 'One' })
  assert.ok(missing.includes('synopsis'))
  assert.ok(missing.includes('still'))
  assert.ok(missing.includes('airDate'))
})
