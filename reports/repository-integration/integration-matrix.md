# Integration matrix

Status legend: **IMPLEMENTED** = code exists in this branch; **TESTED** = covered by an executed test; **VERIFIED** = checked against live or real external output; **REFERENCE** = research/architecture only; **REJECTED** = not used.

## Adapter contracts

| Contract | CINEMAX module | Status | Evidence |
| --- | --- | --- | --- |
| Shared result/diagnostics | `src/integrations/shared/result.ts` | IMPLEMENTED, TESTED | `scripts/test/integrations.test.mjs` |
| MediaMetadataAdapter / AnimeMetadataAdapter | `src/integrations/metadata/identity.ts` | IMPLEMENTED, TESTED | identity conflict and fuzzy-match tests |
| MediaSourceAdapter | `src/integrations/playback/source-classification.ts` | IMPLEMENTED, TESTED | native/embed/external/unverified tests |
| PlaybackCapabilityAdapter | `src/integrations/playback/capabilities.ts` | IMPLEMENTED, TESTED | native HLS vs MSE-only tests |
| SourceHealthAdapter | `src/integrations/providers/source-registry.ts` | IMPLEMENTED, TESTED | registry publishability/merge tests; live audit |
| VideoQualityAdapter | `src/integrations/quality/probe.ts`; `scripts/integrations/probe-media.ts` | IMPLEMENTED, TESTED, VERIFIED | real ffprobe on generated media; 11/11 tests |
| SubtitleAdapter | `src/integrations/subtitles/webvtt.ts` | IMPLEMENTED, TESTED | parse, SRT conversion, RTL, offset tests |
| MediaProcessingAdapter | `src/integrations/workers/job-contract.ts` | IMPLEMENTED, TESTED | state-machine tests; benchmark report |
| WatchProgressAdapter | not changed; existing `PlaybackContext` / local progress remains | PRESERVED | existing site suite |
| Diagnostics | registry audit + STAR 01 + browser verification | IMPLEMENTED, VERIFIED | audit JSON, STAR report, live evidence |

## Repository-to-work mapping

| Repository(s) | Reuse | Result |
| --- | --- | --- |
| FFmpeg/FFmpeg | External `ffprobe` worker | INTEGRATE (binary not bundled) |
| hls.js, Shaka Player, dash.js | Capability detection and honest `requires-library` state | ADAPT |
| vtt.js (Mozilla / Video.js) | WebVTT parsing behaviour reference | ADAPT |
| Anime4K | Shader/enhancement reference; native and enhanced kept separate | ADAPT |
| Playwright | Existing browser verification methodology | ADAPT |
| MALSync | Clean-room identifier/progress contract | REFERENCE_ONLY |
| Miru, Seanime, Jellyfin, Kodi, Emby | Library/plugin/scan architecture | REFERENCE_ONLY |
| MovieBox-Tui, AniWorld-Downloader | Provider abstraction / metadata flow | REFERENCE_ONLY; providers excluded |
| Whisper, faster-whisper, WhisperX | Optional ASR worker reference | REFERENCE_ONLY; not enabled |
| Real-ESRGAN, waifu2x-ncnn-vulkan, RIFE, Video2X, Upscayl | Optional native enhancement workers | REFERENCE_ONLY; not enabled |
| Sonarr, Radarr, Prowlarr, WebTorrent | None | REJECTED |
| Waifu2x-Extension-GUI | None | REJECTED (personal-use license) |
| animos, AniCh | None | REJECTED (no license) |
| zenshin, anime-downloader, animdl, Mangal | None | REJECTED (providers, stale, or content type) |

## Supplied-repository decisions

| # | Repository | Decision | Core reason |
| ---: | --- | --- | --- |
| 1 | phoenixthrush/AniWorld-Downloader | REFERENCE_ONLY | MIT; provider extractors and adult models excluded |
| 2 | keerthivasansa/animos | REJECT | no license |
| 3 | hitarth-gg/zenshin | REJECT | GPL; unapproved providers |
| 4 | anime-dl/anime-downloader | REJECT | stale scrapers |
| 5 | justfoolingaround/animdl | REJECT | scraper-first; GPL |
| 6 | metafates/mangal | REJECT | manga only; archived |
| 7 | mesamirh/MovieBox-Tui | REFERENCE_ONLY | provider abstraction only; providers not approved |
| 8 | MALSync/MALSync | REFERENCE_ONLY | clean-room mapping; no GPL code copied |
| 9 | miru-project/miru-app | REFERENCE_ONLY | plugin architecture; AGPL |
| 10 | 5rahim/seanime | REFERENCE_ONLY | library architecture; torrent/debrid excluded |
| 11 | Sle2p/AniCh | REJECT | no license |
| 12 | bloc97/Anime4K | ADAPT | MIT shader reference; no shader runtime enabled |
| 13 | AaronFeng753/Waifu2x-Extension-GUI | REJECT | personal-use-only license |
| 14 | Djdefrag/QualityScaler | REFERENCE_ONLY | desktop GUI; no stable worker interface |

## What was actually integrated

- A real external FFprobe worker (`scripts/integrations/probe-media.ts`) that measured a generated 640×360 MP4.
- A real registry audit (`scripts/integrations/export-source-registry.ts`) over the existing 26 sources.
- A real live playback verification for two sources (`m-45745`, `m-3085`).
- Clean-room TypeScript adapters for identity, source classification, capabilities, subtitles, registry and jobs.

## What was intentionally not integrated

- No new player library (the current player owner must approve).
- No new provider, iframe or stream extractor.
- No GPL/AGPL code.
- No Anime4K/Real-ESRGAN/Whisper execution.
- No catalogue rebuild or bulk metadata import.
- No auth or account provider.
- No deployment or merge in this phase.
