# Repository ranking

Ranked by *usefulness to CINEMAX as it exists today*, not by stars.

| # | Project | What it actually gives us | Decision |
|---|---|---|---|
| 1 | **We wrote it** — `src/integrations/*` | subtitle conversion, capability probing, source health, honest quality | IMPLEMENTED |
| 2 | hls.js | HLS in MSE, needed the moment an archive publishes a playlist | INTEGRATE next |
| 3 | MALSync | documented MAL/AniList/Kitsu ID mapping; clean-room progress adapter | ADAPT |
| 4 | FFmpeg / ffprobe | the only trustworthy quality measurement | ADAPT (worker) |
| 5 | MediaInfo | second opinion on container/stream metadata | ADAPT (worker) |
| 6 | Anime4K | optional local enhancement | ADAPT (worker) |
| 7 | QualityScaler | optional local upscaling | ADAPT (worker) |
| 8 | faster-whisper | optional subtitle draft generation | ADAPT (worker) |
| 9 | shaka-player | if DASH ever appears | REFERENCE_ONLY |
| 10 | SubtitleEdit / Aegisub | format semantics for our parser | REFERENCE_ONLY |
| 11 | Seanime / Jellyfin / Kodi | library and scheduling architecture | REFERENCE_ONLY |
| 12 | animdl / anime-downloader | provider-registry shape | REFERENCE_ONLY |
| 13 | mangal | manga stays a separate content type | REFERENCE_ONLY |
| — | AniWorld, zenshin, AniCh, MovieBox-Tui, animos | unlicensed source scraping | REJECT |

## Why the "downloader" cluster is rejected as code

Every one of them is a *client for sources CINEMAX has no rights to*. Importing
even one would put a link in `sources.json` that no licence covers, which is the
exact failure the mission defines: a catalogue that displays fake playable links.
Their architecture is still worth reading — hence `REFERENCE_ONLY`, not silence.
