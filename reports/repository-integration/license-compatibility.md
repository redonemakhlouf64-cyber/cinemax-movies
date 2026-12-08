# Licence compatibility

| Licence | Projects | Usable in CINEMAX? |
|---|---|---|
| MIT | Anime4K, QualityScaler, mangal, plyr, ArtPlayer, faster-whisper, whisper, SubtitleEdit, rife-ncnn-vulkan | Yes, with attribution. MIT code may be adapted. |
| Apache-2.0 | shaka-player, MovieBox-Tui | Yes, with NOTICE. Patent grant included. |
| BSD-2 / BSD-3 | MediaInfo, (dash.js, Aegisub per project) | Yes, with attribution. |
| GPL-2.0 | Jellyfin, Kodi, HandBrake | **No code import.** Process boundary only (run as an external binary). |
| GPL-3.0 | zenshin, animdl, MALSync, Seanime | **No code import.** Clean-room adapter or external process only. |
| Unlicense | anime-downloader | Public domain; still rejected on rights grounds, not licensing. |
| `NONE` | animos, AniCh | **All rights reserved.** Cannot copy a single line. |
| `NOASSERTION` | hls.js, video.js, dash.js, FFmpeg, VapourSynth, Waifu2x-Extension-GUI, Aegisub | **Unknown until the LICENSE file is read.** GitHub's field is not a licence. |

## Consequence for this branch

- Zero lines copied from any GPL project.
- Zero lines copied from `NONE` projects.
- `shared/`, `subtitles/`, `quality/`, `playback/`, `diagnostics/` are written
  from the public format specifications (WebVTT, SRT, ASS, ffprobe JSON), not
  from any upstream source file.
- FFmpeg is invoked as a process by a future worker, never linked into the
  bundle. The build flags of that binary decide LGPL vs GPL, and that must be
  recorded before any output is published.
