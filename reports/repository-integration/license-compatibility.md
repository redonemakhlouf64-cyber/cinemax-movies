# License compatibility review

This review covers the 75 repositories inspected for the integration mission. It is not a legal opinion. CINEMAX does not copy third-party source code in this phase; the new adapter code is original and uses only public specifications and contracts.

## Summary

| Decision | Count |
| --- | ---: |
| INTEGRATE | 1 |
| ADAPT | 7 |
| REFERENCE_ONLY | 55 |
| REJECT | 12 |
| Total | 75 |

The single direct integration is an **external FFmpeg/ffprobe worker**. No FFmpeg binary, GPL code or AGPL code is committed to this repository.

## Licenses that matter

| Repository / family | License | Decision | Obligation / finding |
| --- | --- | --- | --- |
| FFmpeg/FFmpeg | LGPL-2.1-or-later; optional GPL parts if built with `--enable-gpl` | INTEGRATE (external worker) | CINEMAX calls the installed `ffprobe` binary. It does not redistribute or link FFmpeg. A future distributed worker image must publish the applicable LGPL/GPL notices and source offer. |
| HLS.js | Apache-2.0 | ADAPT | Capability/behaviour reference only. No code copied. Apache notice required if code is later copied. |
| Shaka Player | Apache-2.0 | ADAPT | DASH/HLS capability reference. No dependency added. |
| dash.js | BSD-3-Clause | ADAPT | DASH capability reference. No code copied. |
| vtt.js (Mozilla and Video.js forks) | Apache-2.0 | ADAPT | WebVTT behaviour reference; parser is clean-room. |
| Anime4K | MIT | ADAPT | Shader reference only. No shader files are bundled. Attribution required if shaders are later distributed. |
| MALSync | GPL-3.0 | REFERENCE_ONLY | No code copied. Clean-room identity/progress contract only. |
| Miru | AGPL-3.0 | REFERENCE_ONLY | No code copied. Network-copyleft would apply to a modified network service. |
| Seanime | GPL-3.0 | REFERENCE_ONLY | Architecture reference only; torrent/debrid features excluded. |
| Jellyfin / Jellyfin Web | GPL-2.0 | REFERENCE_ONLY | Architecture/UI reference only. No code copied. |
| Kodi | GPL-2.0 | REFERENCE_ONLY | Media-center reference only. |
| Sonarr / Radarr / Prowlarr | GPL-3.0 | REJECT | Acquisition automation (torrent/usenet) is outside the approved scope. |
| WebTorrent | MIT | REJECT | Licence is permissive, but P2P torrent distribution creates legal, privacy and availability risk for this site. |
| Waifu2x-Extension-GUI | Personal use only; commercial use requires purchase | REJECT | The LICENSE file explicitly restricts free use to personal use. It cannot be adopted by a public/commercial site. |
| Real-ESRGAN | BSD-3-Clause | REFERENCE_ONLY | Optional future worker; models and native runtime are not bundled. |
| waifu2x-ncnn-vulkan | MIT | REFERENCE_ONLY | Native Vulkan tool; no web integration. |
| RIFE | MIT | REFERENCE_ONLY | Optional future frame-interpolation worker. |
| Anime4KCPP | GPL-3.0 | REFERENCE_ONLY | Native GPL upscaler; not copied. |
| video2x | AGPL-3.0 | REFERENCE_ONLY | No code copied; AGPL obligations would apply to a modified distributed worker. |
| Upscayl | AGPL-3.0 | REFERENCE_ONLY | Desktop upscaler; not a web dependency. |
| GFPGAN | Apache-2.0 | REFERENCE_ONLY | Face restoration; third-party component terms must be reviewed before use. |
| HandBrake | GPL-2.0 | REFERENCE_ONLY | Transcoding reference only. |
| VapourSynth | LGPL-2.1 | REFERENCE_ONLY | Scriptable processing reference; native only. |
| Subtitle Edit | MIT | REFERENCE_ONLY | Subtitle editing/format reference. |
| Aegisub | BSD-3-Clause | REFERENCE_ONLY | ASS/SSA authoring reference. |
| libass | ISC | REFERENCE_ONLY | Native ASS renderer; not bundled. |
| GPAC | LGPL-2.1 | REFERENCE_ONLY | Packaging/transcoding reference. |
| MediaInfo / MediaInfoLib | BSD-2-Clause | REFERENCE_ONLY | Probe metadata reference; no binary bundled. |
| Playwright | Apache-2.0 | ADAPT | Existing CINEMAX browser-test methodology; no new dependency beyond `playwright-core` already present. |
| axe-core | MPL-2.0 | REFERENCE_ONLY | Accessibility audit reference; not wired into CI. |
| Lighthouse | Apache-2.0 | REFERENCE_ONLY | Audit reference. |
| lychee | Apache-2.0 | REFERENCE_ONLY | Broken-link audit reference. |
| Jikan | MIT | REFERENCE_ONLY | MyAnimeList API reference; documented API only. |
| Kitsu tools | Apache-2.0 | REFERENCE_ONLY | Metadata/identity reference; stale tooling. |
| Yamtrack | AGPL-3.0 | REFERENCE_ONLY | Tracking reference; no code copied. |
| Wikidata Toolkit | Apache-2.0 | REFERENCE_ONLY | Entity/identifier reference. |
| Open Library | AGPL-3.0 | REJECT | Book catalogue, outside movie/animation scope. |
| OpenRefine | BSD-3-Clause | REFERENCE_ONLY | Data-cleaning reference. |
| AniWorld-Downloader | MIT | REFERENCE_ONLY | Provider extractors include adult models; no code or provider reused. |
| animos | No license file | REJECT | No reuse permission. |
| AniCh | No license file | REJECT | No reuse permission. |
| zenshin | GPL-3.0 | REJECT | Provider-first app; no clean adapter and no approved providers. |
| anime-downloader | Unlicense | REJECT | Permissive but stale scrapers and unverified providers. |
| animdl | GPL-3.0 | REJECT | Scraper-first tool; no approved providers. |
| Mangal | MIT | REJECT | Manga-only; archived; separate content type. |
| MovieBox-Tui | Apache-2.0 | REFERENCE_ONLY | Provider abstraction reference; providers not approved. |
| QualityScaler | MIT | REFERENCE_ONLY | Desktop GUI; no stable worker interface. |

## Obligations for the implemented code

The new `src/integrations/` code is original. It does not include copied functions from GPL, AGPL or personal-use projects. It implements public behaviour described by the WebVTT and FFprobe JSON formats.

If future work copies code:

1. Add the upstream copyright and license notice.
2. Keep GPL/AGPL code out of the browser bundle unless the whole distribution complies.
3. Do not use the personal-use Waifu2x license without permission.
4. Preserve FFmpeg's LGPL/GPL notices in any distributed worker image.
5. Review model licenses separately from application licenses.

## Blocked license items

- `Waifu2x-Extension-GUI` is blocked by a personal-use-only license.
- `AniCh` and `animos` have no license file; they cannot be reused.
- Commercial use of FFmpeg builds with GPL-only components requires a separate review.
- Anime4K shader distribution would require attribution and a player/worker review before activation.
