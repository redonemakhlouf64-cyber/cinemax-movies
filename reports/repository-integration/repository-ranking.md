# Repository ranking

Ranking is by usefulness to the CINEMAX adapter architecture, not by stars. A high-star application is still rejected if its license, providers or runtime cannot be used lawfully on GitHub Pages.

| Rank | Repository | Category | Decision | Why |
| ---: | --- | --- | --- | --- |
| 1 | phoenixthrush/AniWorld-Downloader | supplied | REFERENCE_ONLY | MIT and actively maintained, but its value is provider extraction rather than a reusable metadata contract. Adult providers must remain excluded. |
| 2 | keerthivasansa/animos | supplied | REJECT | Rejected for missing license and low reuse value. The project cannot be copied safely. |
| 3 | hitarth-gg/zenshin | supplied | REJECT | Relevant product, but not a clean metadata/playback library and its providers are not approved for CINEMAX. |
| 4 | anime-dl/anime-downloader | supplied | REJECT | Unlicense removes legal friction but stale scrapers and unverified providers make it unsuitable for a production registry. |
| 5 | justfoolingaround/animdl | supplied | REJECT | A scraper-first tool. CINEMAX must only publish documented, authorized sources. |
| 6 | metafates/mangal | supplied | REJECT | Useful for a future manga product but explicitly out of scope for the movie/animation playback mission. |
| 7 | mesamirh/MovieBox-Tui | supplied | REFERENCE_ONLY | Apache-2.0 and well-structured, but CINEMAX cannot treat its providers as authorized sources. |
| 8 | MALSync/MALSync | supplied | REFERENCE_ONLY | Its identifier mapping and progress model are valuable, but CINEMAX will implement only a clean-room adapter. |
| 9 | miru-project/miru-app | supplied | REFERENCE_ONLY | Good architecture reference, but bundling or adapting its extensions would import legal and supply-chain risk. |
| 10 | 5rahim/seanime | supplied | REFERENCE_ONLY | Strong library/scanning reference, but not a drop-in integration and its acquisition features require separate lawful review. |
| 11 | Sle2p/AniCh | supplied | REJECT | No license and provider-first design. Cannot be reused or published as a source adapter. |
| 12 | bloc97/Anime4K | supplied | ADAPT | MIT shaders are a credible optional enhancement source. CINEMAX records native and enhanced resolution separately and does not claim a 480p source became native 1080p. |
| 13 | AaronFeng753/Waifu2x-Extension-GUI | supplied | REJECT | The LICENSE file restricts use to personal use and requires a paid premium version for commercial use. CINEMAX cannot adopt it. |
| 14 | Djdefrag/QualityScaler | supplied | REFERENCE_ONLY | MIT and relevant, but not a stable worker integration in this phase. |
| 15 | jikan-me/jikan | metadata | REFERENCE_ONLY | MyAnimeList API client concepts; use documented API server-side only |
| 16 | jikan-me/jikan-rest | metadata | REFERENCE_ONLY | REST API reference; no direct browser dependency |
| 17 | hummingbird-me/kitsu-tools | metadata | REFERENCE_ONLY | Kitsu metadata/identity reference; stale tooling |
| 18 | FuzzyGrim/Yamtrack | metadata | REFERENCE_ONLY | Media tracking/progress reference; AGPL-3.0 |
| 19 | AniList/ApiV2-GraphQL-Docs | metadata | REFERENCE_ONLY | Relevant reference; no direct reuse. |
| 20 | wikidata/Wikidata-Toolkit | metadata | REFERENCE_ONLY | Relevant reference; no direct reuse. |
| 21 | OpenLibrary/openlibrary | metadata | REFERENCE_ONLY | Relevant reference; no direct reuse. |
| 22 | OpenRefine/OpenRefine | metadata | REFERENCE_ONLY | Data-cleaning reference for imports; not a runtime dependency |
| 23 | video-dev/hls.js | playback | ADAPT | HLS capability contract reference; no new player dependency in this phase |
| 24 | shaka-project/shaka-player | playback | ADAPT | DASH/HLS capability contract reference; Apache-2.0 |
| 25 | Dash-Industry-Forum/dash.js | playback | ADAPT | DASH capability contract reference; BSD licence |
| 26 | videojs/video.js | playback | REFERENCE_ONLY | Player/control reference only; current CINEMAX player owner must approve any replacement |
| 27 | sampotts/plyr | playback | REFERENCE_ONLY | Deprecated upstream; security updates only |
| 28 | muxinc/media-chrome | playback | REFERENCE_ONLY | Web-component control UX reference |
| 29 | clappr/clappr | playback | REFERENCE_ONLY | Plugin player architecture reference |
| 30 | videojs/http-streaming | playback | REFERENCE_ONLY | HLS/DASH implementation reference |
| 31 | mpv-player/mpv | playback | REFERENCE_ONLY | Native playback capability reference; not deployable to Pages |
| 32 | zhw2590582/ArtPlayer | playback | REFERENCE_ONLY | HTML5 player UI reference |
| 33 | mediaelement/mediaelement | playback | REFERENCE_ONLY | Player API reference |
| 34 | webtorrent/webtorrent | playback | REJECT | P2P torrent distribution creates legal, privacy and availability risk |
| 35 | openai/whisper | subtitles | REFERENCE_ONLY | Optional offline ASR worker reference; no machine transcript replaces verified subtitles |
| 36 | SYSTRAN/faster-whisper | subtitles | REFERENCE_ONLY | Optional faster ASR worker reference |
| 37 | m-bain/whisperX | subtitles | REFERENCE_ONLY | Optional word-timestamp ASR worker reference |
| 38 | xenova/whisper-web | subtitles | REFERENCE_ONLY | Browser ASR reference; model size and accuracy require separate approval |
| 39 | SubtitleEdit/subtitleedit | subtitles | REFERENCE_ONLY | Subtitle editing/format reference; desktop GUI |
| 40 | Aegisub/Aegisub | subtitles | REFERENCE_ONLY | ASS/SSA authoring reference; desktop GUI |
| 41 | libass/libass | subtitles | REFERENCE_ONLY | ASS renderer reference; native library not bundled |
| 42 | videojs/vtt.js | subtitles | ADAPT | WebVTT parsing behaviour reference; CINEMAX parser is clean-room |
| 43 | mozilla/vtt.js | subtitles | ADAPT | WebVTT parsing behaviour reference; Apache-2.0 |
| 44 | gpac/gpac | subtitles | REFERENCE_ONLY | Packaging/transcoding reference; LGPL-2.1 |
| 45 | jellyfin/jellyfin-web | subtitles | REFERENCE_ONLY | Media UI/progress reference; GPL-2.0 |
| 46 | FFmpeg/FFmpeg | processing | INTEGRATE | External worker invokes installed ffprobe/ffmpeg; no binary is committed or bundled |
| 47 | HandBrake/HandBrake | processing | REFERENCE_ONLY | Transcoding reference; no browser or Pages runtime |
| 48 | vapoursynth/vapoursynth | processing | REFERENCE_ONLY | Scriptable processing reference; native only |
| 49 | xinntao/Real-ESRGAN | processing | REFERENCE_ONLY | Optional upscaling worker reference; GPU models not bundled |
| 50 | nihui/waifu2x-ncnn-vulkan | processing | REFERENCE_ONLY | Optional Vulkan upscaling worker reference; native binary |
| 51 | hzwer/ECCV2022-RIFE | processing | REFERENCE_ONLY | Optional frame-interpolation worker reference |
| 52 | k4yt3x/video2x | processing | REFERENCE_ONLY | AGPL-3.0 upscaling framework; worker only after licence review |
| 53 | upscayl/upscayl | processing | REFERENCE_ONLY | AGPL-3.0 desktop upscaler; not a web dependency |
| 54 | TencentARC/GFPGAN | processing | REFERENCE_ONLY | Face restoration reference; licence needs clarification |
| 55 | nagadomi/waifu2x | processing | REFERENCE_ONLY | Anime upscaling reference; Lua/Torch legacy |
| 56 | TianZerL/Anime4KCPP | processing | REFERENCE_ONLY | GPL-3.0 upscaler reference; native worker only |
| 57 | staxrip/staxrip | processing | REFERENCE_ONLY | Windows encoding GUI reference |
| 58 | NVIDIA/VideoProcessingFramework | processing | REFERENCE_ONLY | Archived GPU processing reference |
| 59 | rust-av/Av1an | processing | REFERENCE_ONLY | GPL-3.0 scene-based encoding reference |
| 60 | jellyfin/jellyfin | library | REFERENCE_ONLY | Library/server architecture reference; no server introduced |
| 61 | xbmc/xbmc | library | REFERENCE_ONLY | Media center/library reference |
| 62 | Sonarr/Sonarr | library | REJECT | Torrent/usenet acquisition automation is outside approved scope |
| 63 | Radarr/Radarr | library | REJECT | Torrent/usenet acquisition automation is outside approved scope |
| 64 | Prowlarr/Prowlarr | library | REJECT | Indexer manager for torrent/usenet acquisition |
| 65 | MediaBrowser/Emby | library | REFERENCE_ONLY | Media server reference; GPL server is not part of CINEMAX Pages |
| 66 | mediaarea/MediaInfo | quality | REFERENCE_ONLY | Relevant reference; no direct reuse. |
| 67 | mediaarea/MediaInfoLib | quality | REFERENCE_ONLY | Relevant reference; no direct reuse. |
| 68 | kkroening/ffmpeg-python | quality | REFERENCE_ONLY | Worker scripting reference |
| 69 | imageio/imageio-ffmpeg | quality | REFERENCE_ONLY | Worker scripting reference |
| 70 | microsoft/playwright | quality | ADAPT | Browser verification methodology already used by CINEMAX tests |
| 71 | dequelabs/axe-core | quality | REFERENCE_ONLY | Accessibility audit reference; not yet wired into CI |
| 72 | GoogleChrome/lighthouse | quality | REFERENCE_ONLY | Performance/accessibility audit reference |
| 73 | lycheeverse/lychee | quality | REFERENCE_ONLY | Broken-link audit reference |
| 74 | puppeteer/puppeteer | quality | REFERENCE_ONLY | Browser automation alternative; Playwright remains the project standard |
| 75 | mozilla/readability | quality | REJECT | Article readability library, outside media scope |

Totals: 14 supplied + 61 additional = 75 repositories inspected.
