# Integration matrix

## Supplied 14

| Repo | Licence | Decision | Role |
|---|---|---|---|
| [phoenixthrush/AniWorld-Downloader](https://github.com/phoenixthrush/AniWorld-Downloader) | MIT | REFERENCE_ONLY | Python CLI/JSON API downloader. Metadata-model reference only; all adult providers must stay disabled. No web component reused. |
| [keerthivasansa/animos](https://github.com/keerthivasansa/animos) | — | REFERENCE_ONLY | TypeScript anime discovery app, no licence file and stale since 2024-02. UI reference only; cannot copy without a licence. |
| [hitarth-gg/zenshin](https://github.com/hitarth-gg/zenshin) | GPL-3.0 | REFERENCE_ONLY | GPL-3.0 anime streaming app that relies on third-party scrapers. Architecture reference only; no scraper code reused. |
| [anime-dl/anime-downloader](https://github.com/anime-dl/anime-downloader) | Unlicense | REFERENCE_ONLY | Unlicense Python downloader, stale since 2022. Source-adapter design reference only. |
| [justfoolingaround/animdl](https://github.com/justfoolingaround/animdl) | GPL-3.0 | REFERENCE_ONLY | GPL-3.0 Python scraper. Not reused (scraper + copyleft). |
| [metafates/mangal](https://github.com/metafates/mangal) | MIT | REFERENCE_ONLY | MIT Go manga CLI, archived 2025-04. Manga is a separate content type; reading-library reference only. |
| [mesamirh/MovieBox-Tui](https://github.com/mesamirh/MovieBox-Tui) | Apache-2.0 | REFERENCE_ONLY | Apache-2.0 Rust TUI. Provider/streaming abstraction reference; its providers are not lawful for public streaming. |
| [MALSync/MALSync](https://github.com/MALSync/MALSync) | GPL-3.0 | REFERENCE_ONLY | GPL-3.0 progress-sync + anime id mapping. Clean-room adapter over public APIs preferred; no GPL code copied. |
| [miru-project/miru-app](https://github.com/miru-project/miru-app) | AGPL-3.0 | REFERENCE_ONLY | AGPL-3.0 Flutter app. Plugin/library interface reference only; AGPL + torrent features excluded. |
| [5rahim/seanime](https://github.com/5rahim/seanime) | GPL-3.0 | REFERENCE_ONLY | GPL-3.0 Go media server. Library-scan / progress / scheduling reference; torrent/debrid excluded. |
| [Sle2p/AniCh](https://github.com/Sle2p/AniCh) | — | REFERENCE_ONLY | Dart app with no licence file. UI reference only; cannot copy. |
| [bloc97/Anime4K](https://github.com/bloc97/Anime4K) | MIT | REFERENCE_ONLY | MIT GLSL shaders. Optional worker-side shader; cannot run in the Pages bundle. Reports native vs enhanced resolution separately. |
| [AaronFeng753/Waifu2x-Extension-GUI](https://github.com/AaronFeng753/Waifu2x-Extension-GUI) | NOASSERTION | REFERENCE_ONLY | C++ desktop GUI (NOASSERTION licence). Engine usable only via a local worker, never bundled. |
| [Djdefrag/QualityScaler](https://github.com/Djdefrag/QualityScaler) | MIT | REFERENCE_ONLY | MIT Python AI upscaler. Local-worker job reference only; not bundled in the web app. |

## Discovered 91 — decision breakdown

- **REFERENCE_ONLY**: 99
- **ADAPT**: 2
- **REJECT**: 4

Full per-repo decisions: `additional-repositories.json` and `repository-ranking.md`.

## Adapters implemented in CINEMAX (original TypeScript)

| Adapter | Path | Status |
|---|---|---|
| Result/diagnostic contract | src/integrations/shared/result.ts | IMPLEMENTED+TESTED |
| Provenance/authorization | src/integrations/shared/provenance.ts | IMPLEMENTED+TESTED |
| Subtitle (SRT/VTT/RTL) | src/integrations/subtitles/subtitles.ts | IMPLEMENTED+TESTED |
| Playback capability | src/integrations/playback/capabilities.ts | IMPLEMENTED+TESTED |
| FFprobe quality | src/integrations/quality/ffprobe.ts | IMPLEMENTED+TESTED |
| Watch progress | src/integrations/tracking/watch-progress.ts | IMPLEMENTED+TESTED |
| Source registry | src/integrations/registry/source-registry.ts | IMPLEMENTED+TESTED |
| Failure classification | src/integrations/diagnostics/failure.ts | IMPLEMENTED+TESTED |
