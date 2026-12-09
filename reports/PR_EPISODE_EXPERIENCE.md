# Draft PR — series & episode experience

> Not pushed. Pushing the branch and opening the PR require explicit approval.

## Title

feat: integrate verified series seasons and episode routes

## Branch

`agent4/series-episode-integration` → base `8d16c07`

## Summary

- Adds `/watch/:id/season/:season/episode/:episode` while keeping `/watch/:id` unchanged.
- Turns every series episode row into a link to its own episode route; unnumbered specials use the stable episode id rather than a fabricated number.
- Adds previous/next navigation across season boundaries, exact `SxExx` identity, real episode metadata, and explicit metadata-gap disclosure.
- Adds an episode source registry (`public/data/streaming/episode-sources.json`) keyed by `titleId:episodeId`, validated for native HTTPS media with internal-playback authorization.
- Ships the registry empty: no episode is playable or claimed playable. Episodes show a metadata-only unavailable state with no external link or trailer substitution.
- Adds episode-aware progress (`seasonNumber`, `episodeNumber`, `episodeTitle`) using a composite progress key so movie progress remains untouched.
- Updates continue watching to restore the exact episode route and label.
- Adds English/Arabic episode strings with RTL support.

## Validation

- `tsc -b`: pass
- `npm run lint`: 0 errors (7 pre-existing warnings)
- `npm run test:units`: 63 pass
- `npm run test:policy`: 42 pass
- `npm run data:validate`: PASS, 0 errors; 835,947 episodes, 31,454 seasons, 0 numbering errors, 0 duplicate episode IDs
- `npm run build`: pass
- `node scripts/test/player-browser.mjs`: 15 pass
- `node scripts/test/episode-browser.mjs`: 38 pass

## Honest limits

- 0 verified episode video sources; every episode is metadata-only.
- No per-episode synopsis/still/air date exists in the source data; the UI discloses the gaps.
- French is supported for subtitles/audio but the original CINEMAX UI has only English and Arabic; no French UI was invented.
- Full `test:site` was blocked by CPU contention from a parallel worktree process (load average > 13); its completed home checks passed.

## Review notes

- No data was re-imported. `browse/movie.json`, `browse/series.json`, `browse/anime.json`, `episodes/summary.json`, `episodes/index.json` and sampled shards are SHA-256 identical to the verified Streambert source.
- Browser playback tests use a generated local MP4 test pattern because archive.org was unreachable during the run. The application source URLs and registry are unchanged; the episode registry test mapping is test-only and never shipped.
- Performance: `Watch` chunk 29,062 → 36,086 B raw (9,670 → 11,336 B gzip); `TitleDetails` 26,226 → 26,549 B raw; new shared `episode-navigation` chunk 1,507 B. Episode shards load lazily per title (median 1.6 KB); home loads none.
