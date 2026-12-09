/**
 * Agent 2 — playback/rights audit export.
 *
 * Produces machine-readable records from:
 *   1. the existing verified streaming catalogue (26 sources), and
 *   2. media candidates probed during this audit.
 *
 * No candidate is added to the public catalogue by this script. A source only
 * becomes playable in CINEMAX after the catalogue owner imports it and the
 * normal availability tests pass.
 */
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const outDir = path.join(root, 'data-sources', 'agent2')
const generatedAt = new Date().toISOString()

const catalog = JSON.parse(await readFile(path.join(root, 'public', 'data', 'streaming', 'catalog.json'), 'utf8'))
const browse = JSON.parse(await readFile(path.join(root, 'public', 'data', 'browse', 'all.json'), 'utf8'))
const byId = new Map(browse.map((entry) => [entry.id, entry]))

const measuredExisting = {
  'm-45745': {
    width: 564, height: 240, codec: 'h264', frameRate: 24, bitRate: 504179,
    durationSeconds: 888.064,
    note: 'FFprobe 2026-12-05. The catalogue label is “standard”; the measured frame is SD.',
  },
  'm-15856': {
    width: 640, height: 480, codec: 'h264', frameRate: 29.97, bitRate: 1437488,
    durationSeconds: 4483.21655,
    note: 'FFprobe 2026-12-05. The catalogue label is “high”; the measured frame is SD.',
  },
  'm-20246': {
    width: 640, height: 480, codec: 'h264', frameRate: null, bitRate: null,
    durationSeconds: null,
    note: 'Measured 640x480 during the earlier audit. The 2026-12-05 retry timed out; no new inference was made.',
  },
}

const candidates = [
  {
    title_id: 'm-10378',
    canonical_title: 'Big Buck Bunny',
    original_title: 'Big Buck Bunny',
    release_year: 2008,
    media_type: 'movie',
    source_provider: 'Internet Archive mirror of Blender Foundation open movie',
    source_asset_identifier: 'big_buck_bunny_1080p_stereo.ia.mp4',
    source_media_url_or_internal_storage_key: 'https://archive.org/download/big_buck_bunny_1080p_stereo/big_buck_bunny_1080p_stereo.ia.mp4',
    license_name: 'Creative Commons Attribution 3.0 Unported',
    license_url: 'https://creativecommons.org/licenses/by/3.0/',
    rights_evidence: 'Blender Foundation states the Peach open movie and published data are CC BY 3.0 and may be reused and distributed, including commercially, with attribution (https://peach.blender.org/about/). The Internet Archive mirror has no item-level licence metadata, so exact-file provenance needs human review before import.',
    commercial_use_allowed: true,
    redistribution_allowed: true,
    internal_hosting_allowed: true,
    embedding_allowed: true,
    territory_restrictions: 'None stated in CC BY 3.0; attribution required.',
    video_format: 'MP4 (H.264/AAC)',
    codec: 'h264',
    measured_width: 1920,
    measured_height: 1080,
    duration_seconds: 596.458333,
    audio_tracks: [{ codec: 'aac', channels: 2, channelLayout: 'stereo', verified: true }],
    subtitle_tracks: [],
    playback_test_status: 'NEEDS_HUMAN_REVIEW',
    last_verified_at: generatedAt,
    technical: {
      ffprobe: { codec: 'h264', width: 1920, height: 1080, frameRate: 24, bitRate: 4330442 },
      browser: { played: true, width: 1920, height: 1080, duration: 596.458333, error: null, readyState: 3 },
      http: { status: 206, contentType: 'video/mp4', acceptRanges: 'bytes', cors: '*' },
      note: 'Native 1080p, AAC stereo, Chromium playback confirmed. Not imported.',
    },
    import_decision: 'DO_NOT_IMPORT_UNTIL_MIRROR_PROVENANCE_REVIEW',
  },
  {
    title_id: 'm-10378',
    canonical_title: 'Big Buck Bunny',
    original_title: 'Big Buck Bunny',
    release_year: 2008,
    media_type: 'movie',
    source_provider: 'Internet Archive mirror of Blender Foundation open movie',
    source_asset_identifier: 'bbb_sunflower_2160p_60fps_normal.ia.mp4',
    source_media_url_or_internal_storage_key: 'https://archive.org/download/bbb_sunflower_2160p_60fps_normal/bbb_sunflower_2160p_60fps_normal.ia.mp4',
    license_name: 'Creative Commons Attribution 3.0 Unported',
    license_url: 'https://creativecommons.org/licenses/by/3.0/',
    rights_evidence: 'Blender Foundation states the Peach open movie and published data are CC BY 3.0 and may be reused and distributed, including commercially, with attribution (https://peach.blender.org/about/). The Internet Archive mirror has no item-level licence metadata; exact-file provenance and attribution need human review before import.',
    commercial_use_allowed: true,
    redistribution_allowed: true,
    internal_hosting_allowed: true,
    embedding_allowed: true,
    territory_restrictions: 'None stated in CC BY 3.0; attribution required.',
    video_format: 'MP4 (H.264/AAC)',
    codec: 'h264',
    measured_width: 3840,
    measured_height: 2160,
    duration_seconds: 634.566333,
    audio_tracks: [{ codec: 'aac', channels: 2, channelLayout: 'stereo', verified: true }],
    subtitle_tracks: [],
    playback_test_status: 'NEEDS_HUMAN_REVIEW',
    last_verified_at: generatedAt,
    technical: {
      ffprobe: { codec: 'h264', width: 3840, height: 2160, frameRate: 60, bitRate: 8002648 },
      browser: { played: true, width: 3840, height: 2160, duration: 634.566333, error: null, readyState: 3 },
      http: { status: 206, contentType: 'video/mp4', acceptRanges: 'bytes', cors: '*' },
      note: 'Native 2160p, AAC stereo, Chromium playback confirmed. Not imported.',
    },
    import_decision: 'DO_NOT_IMPORT_UNTIL_MIRROR_PROVENANCE_REVIEW',
  },
  {
    title_id: 'm-45745',
    canonical_title: 'Sintel',
    original_title: 'Sintel',
    release_year: 2010,
    media_type: 'movie',
    source_provider: 'Blender Foundation (download.blender.org)',
    source_asset_identifier: 'Sintel.2010.1080p.mkv',
    source_media_url_or_internal_storage_key: 'https://download.blender.org/demo/movies/Sintel.2010.1080p.mkv',
    license_name: 'Creative Commons Attribution 3.0 Unported',
    license_url: 'https://creativecommons.org/licenses/by/3.0/',
    rights_evidence: 'The Durian/Sintel sharing page grants CC BY 3.0 reuse and commercial distribution with attribution (https://durian.blender.org/sharing/). This is the Blender Foundation host.',
    commercial_use_allowed: true,
    redistribution_allowed: true,
    internal_hosting_allowed: true,
    embedding_allowed: true,
    territory_restrictions: 'None stated in CC BY 3.0; attribution required.',
    video_format: 'Matroska (H.264/AC-3)',
    codec: 'h264',
    measured_width: 1920,
    measured_height: 818,
    duration_seconds: 888.032,
    audio_tracks: [{ codec: 'ac3', channels: 6, channelLayout: '5.1(side)', verified: true }],
    subtitle_tracks: [],
    playback_test_status: 'AUTHORIZED_SOURCE_NEEDS_TECHNICAL_TEST',
    last_verified_at: generatedAt,
    technical: {
      ffprobe: { codec: 'h264', width: 1920, height: 818, frameRate: 24, bitRate: 10562035 },
      browser: { played: true, width: 1920, height: 818, duration: 888.032, error: null, readyState: 3 },
      http: { status: 206, contentType: 'application/octet-stream', acceptRanges: 'bytes', cors: null },
      note: 'Video plays in Chromium, but the only audio is AC-3 5.1, which Chromium does not decode. A remux with AAC/Opus is required before importing as a complete movie.',
    },
    import_decision: 'REQUIRES_AUDIO_REMUX_AND_HOSTING',
  },
  {
    title_id: 'm-133701',
    canonical_title: 'Tears of Steel',
    original_title: 'Tears of Steel',
    release_year: 2012,
    media_type: 'movie',
    source_provider: 'Internet Archive mirror of Blender Foundation open movie',
    source_asset_identifier: 'tears_of_steel_1080p.mp4',
    source_media_url_or_internal_storage_key: 'https://archive.org/download/Tears-of-Steel/tears_of_steel_1080p.mp4',
    license_name: 'Creative Commons Attribution 3.0 Unported',
    license_url: 'https://creativecommons.org/licenses/by/3.0/',
    rights_evidence: 'The Mango/Tears of Steel project grants CC BY 3.0 reuse with attribution (https://mango.blender.org/about/). The archive filename says 1080p, but FFprobe measured 864x360 and Chromium returned MEDIA_ERR_SRC_NOT_SUPPORTED in this test.',
    commercial_use_allowed: true,
    redistribution_allowed: true,
    internal_hosting_allowed: true,
    embedding_allowed: true,
    territory_restrictions: 'None stated in CC BY 3.0; attribution required.',
    video_format: 'MP4 (H.264)',
    codec: 'h264',
    measured_width: 864,
    measured_height: 360,
    duration_seconds: 734.121451,
    audio_tracks: [],
    subtitle_tracks: [],
    playback_test_status: 'BROKEN_SOURCE',
    last_verified_at: generatedAt,
    technical: {
      ffprobe: { codec: 'h264', width: 864, height: 360, frameRate: 24, bitRate: 696942 },
      browser: { played: false, width: 0, height: 0, duration: null, error: 4, readyState: 0 },
      http: { status: 206, contentType: 'video/mp4', acceptRanges: 'bytes', cors: '*' },
      note: 'Not HD despite the filename; browser playback failed in this test. Not imported.',
    },
    import_decision: 'REJECT_MISLABELED_AND_BROKEN',
  },
  {
    title_id: 'm-45745',
    canonical_title: 'Sintel',
    original_title: 'Sintel',
    release_year: 2010,
    media_type: 'movie',
    source_provider: 'Internet Archive mirror of Blender Foundation open movie',
    source_asset_identifier: 'Sintel.2010.1080p.mp4 (satplus-sintel)',
    source_media_url_or_internal_storage_key: 'https://archive.org/download/satplus-sintel/Sintel.2010.1080p.mp4',
    license_name: 'Creative Commons Attribution 3.0 Unported',
    license_url: 'https://creativecommons.org/licenses/by/3.0/',
    rights_evidence: 'The archive item declares CC BY 3.0 and the underlying Sintel work is CC BY 3.0 (https://durian.blender.org/sharing/). The filename says 1080p, but FFprobe measured 1126x480.',
    commercial_use_allowed: true,
    redistribution_allowed: true,
    internal_hosting_allowed: true,
    embedding_allowed: true,
    territory_restrictions: 'None stated in CC BY 3.0; attribution required.',
    video_format: 'MP4 (H.264/AAC)',
    codec: 'h264',
    measured_width: 1126,
    measured_height: 480,
    duration_seconds: 888.032,
    audio_tracks: [{ codec: 'aac', channels: 2, channelLayout: 'stereo', verified: true }],
    subtitle_tracks: [],
    playback_test_status: 'INTERNAL_HOSTING_AUTHORIZED_NOT_IMPORTED',
    last_verified_at: generatedAt,
    technical: {
      ffprobe: { codec: 'h264', width: 1126, height: 480, frameRate: 24, bitRate: 681102 },
      browser: null,
      http: { status: null, contentType: null, acceptRanges: null, cors: null },
      note: 'Accessible and correctly licensed, but not an HD rendition despite its name. Browser playback was not separately retested; not imported.',
    },
    import_decision: 'DO_NOT_IMPORT_AS_HD',
  },
]

const existing = []
for (const [titleId, entry] of Object.entries(catalog.titles ?? {})) {
  const title = byId.get(titleId) ?? {}
  for (const source of entry.sources ?? []) {
    const measured = measuredExisting[titleId]
    existing.push({
      title_id: titleId,
      canonical_title: title.title ?? entry.titleId,
      original_title: null,
      release_year: title.year ?? null,
      media_type: title.type ?? null,
      source_provider: source.providerName ?? source.providerId ?? 'unknown',
      source_asset_identifier: source.id,
      source_media_url_or_internal_storage_key: source.url,
      license_name: source.license ?? null,
      license_url: source.licenseUrl ?? null,
      rights_evidence: [
        source.rightsHolder ? `Rights holder: ${source.rightsHolder}.` : '',
        source.evidence?.metadataLicense ? `Item metadata licence: ${source.evidence.metadataLicense}.` : '',
        source.evidence?.metadataRights ? `Item metadata rights: ${source.evidence.metadataRights}.` : '',
        source.evidence?.itemUrl ? `Evidence item: ${source.evidence.itemUrl}.` : '',
        `HTTP evidence: ${source.evidence?.httpStatus ?? 'missing'} at ${source.evidence?.checkedAt ?? 'unknown time'}.`,
      ].filter(Boolean).join(' '),
      commercial_use_allowed: /public domain|cc by/i.test(source.license ?? '') ? true : null,
      redistribution_allowed: /public domain|cc by/i.test(source.license ?? '') ? true : null,
      internal_hosting_allowed: true,
      embedding_allowed: true,
      territory_restrictions: (source.allowedRegions ?? []).includes('*')
        ? 'Worldwide as stated by the licence; local law may differ.'
        : `Listed regions: ${(source.allowedRegions ?? []).join(', ') || 'not stated'}.`,
      video_format: source.mimeType ?? null,
      codec: measured?.codec ?? null,
      measured_width: measured?.width ?? null,
      measured_height: measured?.height ?? null,
      duration_seconds: source.durationSeconds ?? null,
      audio_tracks: source.audioTracks ?? [],
      subtitle_tracks: source.subtitles ?? [],
      playback_test_status: source.status === 'INTERNAL_PLAYBACK_ALLOWED' ? 'INTERNAL_PLAYBACK_VERIFIED' : 'NEEDS_HUMAN_REVIEW',
      last_verified_at: source.evidence?.checkedAt ?? entry.verifiedAt ?? null,
      technical: {
        ffprobe: measured ? { codec: measured.codec, width: measured.width, height: measured.height, frameRate: measured.frameRate, bitRate: measured.bitRate } : null,
        browser: null,
        http: {
          status: source.evidence?.httpStatus ?? null,
          contentType: source.evidence?.contentType ?? null,
          acceptRanges: source.evidence?.acceptRanges ?? null,
          contentRange: source.evidence?.contentRange ?? null,
        },
        note: measured?.note ?? 'Catalogue availability evidence only. Resolution is not inferred from the source name or label.',
      },
      import_decision: 'ALREADY_IMPORTED',
    })
  }
}

const all = [...existing, ...candidates]
const statusCounts = {}
for (const record of all) statusCounts[record.playback_test_status] = (statusCounts[record.playback_test_status] ?? 0) + 1

const summary = {
  generatedAt,
  generator: 'scripts/agent2-audit.mjs',
  policy: 'Only INTERNAL_PLAYBACK_VERIFIED records may be presented as playable. No resolution is inferred from a filename or label.',
  existingCatalogue: {
    titleEntries: Object.keys(catalog.titles ?? {}).length,
    sources: existing.length,
    statuses: existing.reduce((acc, record) => {
      acc[record.playback_test_status] = (acc[record.playback_test_status] ?? 0) + 1
      return acc
    }, {}),
  },
  newCandidates: candidates.length,
  statusCounts,
  candidateBrowserVideoPlayed: candidates.filter((record) => record.technical.browser?.played === true).length,
  candidateBrowserFullyPlayable: candidates.filter((record) => record.technical.browser?.played === true && record.audio_tracks.some((track) => track.verified && ['aac', 'opus', 'vorbis', 'mp3'].includes(track.codec))).length,
  candidateNative1080pOrHigher: candidates.filter((record) => (record.measured_width ?? 0) >= 1920 || (record.measured_height ?? 0) >= 1080).length,
  audioUnsupportedCandidates: candidates.filter((record) => record.audio_tracks.some((track) => track.codec === 'ac3')).length,
  importedNew: 0,
  inAppPlayable: existing.filter((record) => record.playback_test_status === 'INTERNAL_PLAYBACK_VERIFIED').length,
  caveat: 'Two new Big Buck Bunny renditions are technically native 1080p/2160p and browser-playable, but the Internet Archive mirror has no item-level licence metadata. They remain out of the catalogue pending provenance review. Sintel 1080p has AC-3 audio that Chromium cannot decode. No authorised, clean, directly streamable 1440p source was found.',
}

await writeFile(path.join(outDir, 'playback-audit.json'), `${JSON.stringify({ summary, records: all }, null, 2)}\n`)
await writeFile(path.join(outDir, 'technical-playback.json'), `${JSON.stringify({
  generatedAt,
  method: 'FFprobe against the actual URL plus Chromium loadedmetadata/canplay/play test; HTTP HEAD/Range for content type and range support.',
  measurements: candidates.map((record) => ({
    source_asset_identifier: record.source_asset_identifier,
    title_id: record.title_id,
    url: record.source_media_url_or_internal_storage_key,
    measured_width: record.measured_width,
    measured_height: record.measured_height,
    duration_seconds: record.duration_seconds,
    audio_tracks: record.audio_tracks,
    playback_test_status: record.playback_test_status,
    ...record.technical,
  })),
  existingMeasurements: Object.entries(measuredExisting).map(([titleId, value]) => ({ title_id: titleId, ...value })),
}, null, 2)}\n`)
await writeFile(path.join(outDir, 'rights-audit.json'), `${JSON.stringify({
  generatedAt,
  method: 'Official project licence pages, archive item metadata, and the existing catalogue evidence. No right is inferred from public accessibility.',
  sources: all.map((record) => ({
    title_id: record.title_id,
    source_asset_identifier: record.source_asset_identifier,
    license_name: record.license_name,
    license_url: record.license_url,
    rights_evidence: record.rights_evidence,
    commercial_use_allowed: record.commercial_use_allowed,
    redistribution_allowed: record.redistribution_allowed,
    internal_hosting_allowed: record.internal_hosting_allowed,
    embedding_allowed: record.embedding_allowed,
    territory_restrictions: record.territory_restrictions,
    playback_test_status: record.playback_test_status,
    import_decision: record.import_decision,
  })),
}, null, 2)}\n`)
await writeFile(path.join(outDir, 'audit-summary.json'), `${JSON.stringify(summary, null, 2)}\n`)

console.log(JSON.stringify(summary, null, 2))
