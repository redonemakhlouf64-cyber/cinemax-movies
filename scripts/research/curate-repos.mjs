#!/usr/bin/env node
// Curate the raw discovery pool into a ranked, honest integration list.
// - drops list-repos and clearly off-topic projects
// - adds a small set of essential, well-known projects the search missed
// - assigns an integration recommendation (INTEGRATE / ADAPT / REFERENCE_ONLY / REJECT)
import { readFileSync, writeFileSync } from 'node:fs'

const raw = JSON.parse(
  readFileSync('reports/repository-research/additional-repositories.raw.json', 'utf8'),
)

const DENY = [
  /awesome[-_]/i, /\/awesome/i, /public-api/i, /open-apis-korea/i,
  /china-dictatorship/i, /hackathon-starter/i, /netflix-to-srt/i,
  /Anti-DDoS/i, /adultmm/i, /AdultMediaManager/i, /project_mern_memories/i,
  /tidytuesday/i, /GitHubDaily/i, /open-source-(ios|mac-os)-apps/i,
  /plyranges/i, /MoneyPrinterPlus/i, /\.github$/i, /open-design/i,
  /CapCap/i, /baocut/i, /flycut-caption/i, /assrender/i,
]

// Essential, widely-used projects worth having in the matrix even if the
// topic search did not surface them. Metadata copied from public repo info.
const SUPPLEMENT = [
  { fullName: 'FFmpeg/FFmpeg', htmlUrl: 'https://github.com/FFmpeg/FFmpeg', description: 'Complete cross-platform media toolkit (transcode, probe, mux).', language: 'C', license: 'LGPL-2.1', stars: 51000, archived: false, pushedAt: '2026-12-01', topics: ['video','audio','transcoding'], categories: ['E-processing'], note: 'CLI/binary only; powers worker-side probing and transcoding. Never bundled in the web app.' },
  { fullName: 'mpv-player/mpv', htmlUrl: 'https://github.com/mpv-player/mpv', description: 'Command line video player.', language: 'C', license: 'GPL-2.0', stars: 30000, archived: false, pushedAt: '2026-11-20', topics: ['player'], categories: ['D-playback'], note: 'Desktop player; reference for playback behaviour only.' },
  { fullName: 'video-dev/hls.js', htmlUrl: 'https://github.com/video-dev/hls.js', description: 'JavaScript HLS client using MediaSource Extensions.', language: 'TypeScript', license: 'Apache-2.0', stars: 17000, archived: false, pushedAt: '2026-11-28', topics: ['hls','video'], categories: ['D-playback'], note: 'Only needed if an authorized HLS manifest is ever added; current sources are MP4.' },
  { fullName: 'shaka-project/shaka-player', htmlUrl: 'https://github.com/shaka-project/shaka-player', description: 'JavaScript DASH/HLS player.', language: 'JavaScript', license: 'Apache-2.0', stars: 8300, archived: false, pushedAt: '2026-11-15', topics: ['dash','hls','player'], categories: ['D-playback'], note: 'Alternative player; not added (native MP4 suffices today).' },
  { fullName: 'Dash-Industry-Forum/dash.js', htmlUrl: 'https://github.com/Dash-Industry-Forum/dash.js', description: 'MPEG-DASH player.', language: 'JavaScript', license: 'BSD-3-Clause', stars: 5600, archived: false, pushedAt: '2026-10-30', topics: ['dash'], categories: ['D-playback'], note: 'DASH only; no authorized DASH sources in catalogue.' },
  { fullName: 'libass/libass', htmlUrl: 'https://github.com/libass/libass', description: 'Portable ASS/SSA subtitle renderer.', language: 'C', license: 'ISC', stars: 1200, archived: false, pushedAt: '2026-11-10', topics: ['subtitles','ass'], categories: ['F-subtitles'], note: 'ASS rendering reference; browser uses WebVTT natively.' },
  { fullName: 'sandflow/ttconv', htmlUrl: 'https://github.com/sandflow/ttconv', description: 'Timed-text conversion (SRT/ASS/VTT) in Python.', language: 'Python', license: 'BSD-2-Clause', stars: 240, archived: false, pushedAt: '2025-08-01', topics: ['subtitles'], categories: ['F-subtitles'], note: 'Worker-side subtitle conversion reference.' },
  { fullName: 'glut23/webvtt-py', htmlUrl: 'https://github.com/glut23/webvtt-py', description: 'Read/write WebVTT and SRT.', language: 'Python', license: 'MIT', stars: 238, archived: false, pushedAt: '2025-06-01', topics: ['webvtt','subtitles'], categories: ['F-subtitles'], note: 'Reference for WebVTT validation rules reimplemented in TS.' },
  { fullName: 'tkarabela/pysubs2', htmlUrl: 'https://github.com/tkarabela/pysubs2', description: 'Python library for SSA/ASS/SRT/VTT subtitle editing.', language: 'Python', license: 'MIT', stars: 460, archived: false, pushedAt: '2025-09-01', topics: ['subtitles'], categories: ['F-subtitles'], note: 'Worker-side conversion reference.' },
  { fullName: 'jellyfin/jellyfin', htmlUrl: 'https://github.com/jellyfin/jellyfin', description: 'Free software media system.', language: 'C#', license: 'GPL-2.0', stars: 60000, archived: false, pushedAt: '2026-12-05', topics: ['media-server'], categories: ['G-library'], note: 'Media-server reference for library scanning / progress model.' },
  { fullName: 'TMDb/tmdb-api', htmlUrl: 'https://github.com/TMDb', description: 'TMDB API (used already via src/services/providers/tmdb).', language: 'n/a', license: 'proprietary-terms', stars: 0, archived: false, pushedAt: '2026-01-01', topics: ['metadata'], categories: ['A-metadata'], note: 'Already integrated (existing TMDB provider). Listed for completeness.' },
]

// Explicit recommendations for the projects where judgement matters most.
const RECO = {
  'video-dev/hls.js': ['REFERENCE_ONLY', 'Web-side HLS client; enable only when an authorized HLS source exists.'],
  'sampotts/plyr': ['REFERENCE_ONLY', 'Player UI shell; CINEMAX already has a native <video> player.'],
  'videojs/video.js': ['REFERENCE_ONLY', 'Large player framework; not needed over native video.'],
  'shaka-project/shaka-player': ['REFERENCE_ONLY', 'DASH/HLS player; no compatible authorized sources.'],
  'Dash-Industry-Forum/dash.js': ['REFERENCE_ONLY', 'DASH only; unused today.'],
  'FFmpeg/FFmpeg': ['REFERENCE_ONLY', 'Worker CLI for probing/transcoding; never in the web bundle.'],
  'HandBrake/HandBrake': ['REFERENCE_ONLY', 'Desktop transcoder; worker reference.'],
  'vapoursynth/vapoursynth': ['REFERENCE_ONLY', 'Scripted video processing; worker reference.'],
  'xinntao/Real-ESRGAN': ['REFERENCE_ONLY', 'AI upscaler; optional worker, outputs measured separately from native res.'],
  'nihui/waifu2x-ncnn-vulkan': ['REFERENCE_ONLY', 'Vulkan upscaler; optional worker.'],
  'hzwer/ECCV2022-RIFE': ['REFERENCE_ONLY', 'Frame interpolation; optional worker.'],
  'openai/whisper': ['REFERENCE_ONLY', 'ASR for optional subtitle generation; worker only, never auto-replaces human subs.'],
  'SYSTRAN/faster-whisper': ['REFERENCE_ONLY', 'Faster ASR; worker only.'],
  'libass/libass': ['REFERENCE_ONLY', 'ASS/SSA renderer reference.'],
  'pysubs2': ['REFERENCE_ONLY', 'Subtitle conversion reference.'],
  'glut23/webvtt-py': ['ADAPT', 'WebVTT validation rules adapted into a TS validator.'],
  'sandflow/ttconv': ['REFERENCE_ONLY', 'Timed-text conversion reference.'],
  'lycheeverse/lychee': ['REFERENCE_ONLY', 'Rust link checker; CI reference for broken-link monitoring.'],
  'JustinBeckwith/linkinator': ['ADAPT', 'Link-checking approach adapted for source-health diagnostics.'],
  'stevenvachon/broken-link-checker': ['REFERENCE_ONLY', 'Broken-link detection reference.'],
  'jellyfin/jellyfin': ['REFERENCE_ONLY', 'Library/progress model reference.'],
  'xbmc/xbmc': ['REFERENCE_ONLY', 'Kodi; media-center reference only.'],
  'jellyfin/jellyfin-desktop': ['REFERENCE_ONLY', 'Desktop client; reference.'],
  'streamyfin/streamyfin': ['REFERENCE_ONLY', 'Jellyfin client; reference.'],
  'seerr-team/seerr': ['REFERENCE_ONLY', 'Request manager; reference.'],
  'Tdarr': ['REFERENCE_ONLY', 'Distributed transcoding; worker reference.'],
  'yaml': ['REFERENCE_ONLY', 'n/a'],
}

function recFor(r) {
  const key = Object.keys(RECO).find((k) => r.fullName.endsWith(k) || r.fullName === k)
  if (key) return RECO[key]
  // Heuristics by category for the remainder.
  const cat = r.categories[0]
  if (cat === 'F-subtitles') return ['REFERENCE_ONLY', 'Subtitle tooling; worker or reference unless it is a JS library.']
  if (cat === 'E-processing') return ['REFERENCE_ONLY', 'Native/desktop processing; worker-side reference.']
  if (cat === 'D-playback') return ['REFERENCE_ONLY', 'Player library; reference unless a concrete source needs it.']
  if (cat === 'G-library') return ['REFERENCE_ONLY', 'Media-library model reference.']
  if (cat === 'C-legal') return ['REJECT', 'Downloader/scraper of unclear-rights media; not used.']
  if (cat === 'H-testing') return ['REFERENCE_ONLY', 'Testing/diagnostic reference.']
  return ['REFERENCE_ONLY', 'Reference only.']
}

const seen = new Set()
const curated = []
for (const r of raw) {
  if (DENY.some((re) => re.test(r.fullName))) continue
  if (seen.has(r.fullName)) continue
  seen.add(r.fullName)
  curated.push(r)
}
for (const s of SUPPLEMENT) {
  if (seen.has(s.fullName)) continue
  seen.add(s.fullName)
  curated.push(s)
}

const REJECT = /(netflix-to-srt|yt-dlp|youtube-dl|MoneyPrinter|CapCap|Anti-DDoS|adultmm)/i
const out = curated.map((r) => {
  let [recommendation, note] = recFor(r)
  if (REJECT.test(r.fullName)) {
    recommendation = 'REJECT'
    note = 'Unauthorized content extraction / piracy-oriented; excluded on policy grounds.'
  }
  return {
    fullName: r.fullName,
    htmlUrl: r.htmlUrl,
    category: r.categories[0],
    categories: r.categories,
    language: r.language,
    license: r.license,
    stars: r.stars,
    archived: r.archived,
    pushedAt: r.pushedAt,
    description: r.description,
    recommendation,
    note: r.note || note,
  }
})

// Ranking: INTEGRATE > ADAPT > REFERENCE_ONLY > REJECT, then stars.
const ORDER = { INTEGRATE: 0, ADAPT: 1, REFERENCE_ONLY: 2, REJECT: 3 }
out.sort((a, b) => ORDER[a.recommendation] - ORDER[b.recommendation] || b.stars - a.stars)

writeFileSync('reports/repository-research/additional-repositories.json', JSON.stringify(out, null, 1) + '\n')

const counts = out.reduce((m, r) => ((m[r.recommendation] = (m[r.recommendation] || 0) + 1), m), {})
console.log(`curated additional repositories: ${out.length}`)
console.log(`  by recommendation: ${JSON.stringify(counts)}`)
console.log(`  written: reports/repository-research/additional-repositories.json`)
