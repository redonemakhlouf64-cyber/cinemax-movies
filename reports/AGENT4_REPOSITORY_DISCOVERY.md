# AGENT 4 — repository discovery

Updated: 2026-12-05. This is a shortlist, not an installation plan. No external
repository is added to the production bundle by this branch.

## Already evaluated by the project

The repository already contains detailed discovery reports:

- `reports/CINEMAX_2K_4K_RESEARCH.md` — hls.js, Shaka Player, FFmpeg/FFprobe,
  WebCodecs, Media Source Extensions and quality-selection approaches.
- `reports/REPOSITORY_DISCOVERY_REPORT.md` — catalogue/data and tooling review.
- `reports/USEFUL_GITHUB_DATASETS.md` — open datasets and licences.
- `reports/LICENSE_AND_PERMISSION_AUDIT.md` — rights review.
- `reports/FMOVIESITE_TECHNICAL_RESEARCH.md` — reference-only technical research.

## Shortlist and status

| Project | Official source | Licence | Decision for CINEMAX | Why |
| --- | --- | --- | --- | --- |
| hls.js | https://github.com/video-dev/hls.js | Apache-2.0 | APPROVED_FOR_REFERENCE_ONLY until an authorized HLS source exists | Adds real rendition levels and ABR only when the media actually provides them |
| Shaka Player | https://github.com/shaka-project/shaka-player | Apache-2.0 | APPROVED_FOR_REFERENCE_ONLY | Strong DASH/HLS support; unnecessary while the catalogue is single-file MP4 |
| FFmpeg / FFprobe | https://github.com/FFmpeg/FFmpeg | LGPL/GPL build-dependent | APPROVED_FOR_BUILD_TIME_VERIFICATION | Used to measure real dimensions; not shipped to the browser |
| WebVTT tooling / subtitle validators | project-specific | must be reviewed per repo | NEEDS_LICENSE_REVIEW | Only verified VTT should be offered; no unlicensed subtitle source |
| Whisper / whisper.cpp / faster-whisper | upstream OpenAI / ggerganov / SYSTRAN | MIT / MIT / MIT | APPROVED_FOR_REFERENCE_ONLY | Local subtitle generation is possible, but model size and licensing of each generated track need review |
| Playwright | https://github.com/microsoft/playwright | Apache-2.0 | APPROVED_FOR_TESTING | Already used by the project’s browser suite |
| Vitest | https://github.com/vitest-dev/vitest | MIT | REFERENCE_ONLY | The project already uses Node’s built-in test runner successfully |
| FFprobe-based metadata tools | varies | varies | NEEDS_SECURITY_REVIEW | Do not run unknown install scripts; prefer direct FFprobe calls |

## Rules applied

1. A public repository or source URL is not a rights licence.
2. Do not import a whole application for one algorithm.
3. Prefer zero new runtime dependencies for the current single-file player.
4. Do not add a quality ladder unless the source actually exposes multiple
   measured renditions.
5. Re-check the licence of the exact release/tag before integration.
6. No paid API or credit card requirement.

## Next research targets

- A lawful HD/2K/4K source from a creator or archive with explicit internal
  hosting and redistribution permission.
- A small, well-maintained WebVTT validator with a compatible licence, if the
  existing local validator proves insufficient.
- A static-data sharding pattern for the 30 MB browse index (internal design,
  not a new dependency).
