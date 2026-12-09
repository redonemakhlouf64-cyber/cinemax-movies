# Series & episode experience integration

Date: 2026-12-09
Branch: `agent4/series-episode-integration`
Worktree: `/data/data/com.termux/files/home/cinemax-series-import`
Base commit: `8d16c07` (`feat: integrate measured playback and audit animation discovery`)

## Objective

Expose the verified Streambert series/anime catalogue in the original CINEMAX
site with real season/episode navigation, honest playback states, and
episode-aware progress, without duplicating data, inventing metadata or claiming
playability that has not been verified.

## What changed

| Area | Change |
| --- | --- |
| Route | Added `/watch/:id/season/:season/episode/:episode`; movie `/watch/:id` is unchanged. |
| Series page | Episode rows are now links to their exact episode route (no shared placeholder route). |
| Episode page | Real season/episode code, title, year, runtime, rating, previous/next across season boundaries, metadata gap disclosure. |
| Unnumbered episodes | Route segment falls back to the stable episode id when the catalogue has `number: null`; no fake episode numbers. |
| Episode source registry | `public/data/streaming/episode-sources.json` + `src/services/episodeSources.ts`, keyed by `titleId:episodeId`, validated for native HTTPS video with `INTERNAL_PLAYBACK_ALLOWED` status/authorization. |
| Unavailable state | Episodes without a registered verified source show a metadata-only panel; no `<video>`, no external link, no trailer substitution. |
| Progress | `PlaybackProgress` carries `seasonNumber`, `episodeNumber`, `episodeTitle`; episode progress uses a composite key (`sourceId:episodeId`) so movie progress is untouched. |
| Continue watching | Episode entries link back to the exact episode route and show `SxExx · title`; unnumbered specials use the stored label. |
| i18n | New episode strings in English and Arabic, including RTL layouts. |

Files: `src/pages/Watch.tsx`, `src/pages/TitleDetails.tsx`,
`src/pages/TitleDetails.module.css`, `src/pages/Watch.module.css`,
`src/components/home/ContinueWatching.tsx`,
`src/components/player/VideoPlayer.tsx`, `src/App.tsx`, `src/i18n.ts`,
`src/services/episodeSources.ts`,
`src/services/playback/episode-navigation.ts`,
`src/services/playback/progress.ts`, `src/services/streaming/types.ts`,
`public/data/streaming/episode-sources.json`, tests and test fixtures.

## Data integrity

The catalogue data was already present and was not re-imported.

SHA-256 checks against `/data/data/com.termux/files/home/cinemax-streambert/public/data`:

| File | Result |
| --- | --- |
| `browse/movie.json` | identical (`66980da5…0490`) |
| `browse/series.json` | identical (`3c266346…aa11`) |
| `browse/anime.json` | identical (`4c747e76…a399`) |
| `episodes/summary.json` | identical (`3c8ab952…5989`) |
| `episodes/index.json` | identical (`fddaf24d…7b4a`) |
| Sample shards `t-812`, `t-82319`, `t-24345`, `t-25062`, `t-90841` | identical |

Validation counts (`npm run data:validate`, 2026-12-09):

| Metric | Value |
| --- | ---: |
| Titles | 87,227 |
| Films | 75,139 |
| Series | 10,252 |
| Anime (SAFE) | 1,836 |
| Series with episode metadata | 10,247 |
| Seasons | 31,454 |
| Episodes | 835,947 |
| Unnumbered specials / TV films | 40,645 |
| Episode numbering errors | 0 |
| Duplicate episode IDs | 0 |
| Data validation errors | 0 |
| Warnings | withheld anime: 620 REVIEW, 544 REJECTED |

## Playback status — explicit non-claim

- Verified catalogue episode video sources: **0**.
- The episode registry ships intentionally empty.
- Every catalogue episode currently renders the metadata-only state.
- No external watch link, generic series link or trailer is presented as the
  episode.
- The registry can accept a real source later without changing routes, pages,
  player, or progress keys.

## Performance measurements

### Bundle size, before → after

"Before" is the built `dist` of the base commit in the original
`cinemax-movies` worktree (verified `8d16c07`, no episode route in the Watch
chunk). "After" is the final build of this branch.

| Asset | Before raw / gzip | After raw / gzip | Delta raw / gzip |
| --- | ---: | ---: | ---: |
| `Watch-*.js` | 29,062 / 9,670 B | 36,086 / 11,336 B | +7,024 / +1,666 B |
| `TitleDetails-*.js` | 26,226 / 7,808 B | 26,549 / 7,946 B | +323 / +138 B |
| `episode-navigation-*.js` | — | 1,507 / 689 B | new shared chunk |

The shared `episode-navigation` chunk is cached after first use and is only
pulled by the two routes that need it.

### Episode data payload

| Metric | Value |
| --- | ---: |
| Episode shards | 10,247 |
| Total episode JSON | 75,351,370 B (71.9 MiB) |
| Average shard | 7.2 KB |
| Median shard | 1.6 KB |
| Largest shard | 1.26 MB (`t-812`) |
| Tested title shard (`t-82319`) | 641 B |
| Episode registry (`episode-sources.json`) | 363 B |
| Episode shards loaded on home page | 0 |
| Episode shards loaded on `/title/:id` | 1 (the selected title) |
| Episode shards loaded on an episode route | 1 (the selected title) |

The architecture remains per-title lazy loading. There is no monolithic episode
file and no home-page regression: the registry is fetched only on an episode
route.

## Tests and validation

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc -b --pretty false` | 0 errors |
| Lint | `npm run lint` | 0 errors, 7 pre-existing fast-refresh warnings |
| Unit tests | `npm run test:units` | 63 passed, 0 failed |
| Content policy | `npm run test:policy` | 42 passed, 0 failed |
| Data validation | `npm run data:validate` | PASS, 0 errors |
| Production build | `npm run build` | success |
| Player browser checks | `node scripts/test/player-browser.mjs` | 15 passed |
| Episode browser checks | `node scripts/test/episode-browser.mjs` | 38 passed |
| Full site validation | `npm run test:site` | blocked by environment load (see below) |

Episode browser coverage (38 checks):

- season tabs and exact per-episode links;
- exact episode route and `S1E04` identity;
- metadata-only state with no fabricated `<video>`;
- metadata-gap disclosure;
- previous episode inside a season;
- next episode across a season boundary;
- last-episode disabled state;
- missing episode route;
- unnumbered special resolved by episode id and labelled `Unnumbered`;
- registry activation of the real internal player;
- measured media dimensions (`SD`);
- French subtitle track (`Français`) with LTR direction;
- media clock advancement;
- episode-specific progress key with season/episode identity;
- movie progress not overwritten;
- continue-watching episode label and exact route;
- existing movie playback and movie resume;
- Arabic RTL episode navigation, mobile 390×844 layout, no horizontal overflow.

### External-network note

Archive.org was unreachable from the test environment during the final run.
Browser media bytes are therefore served from a generated FFmpeg test pattern
(`scripts/test/fixtures/player-test-564x240.mp4`, H.264, 564×240, 200 s,
generated content, not film material). The application source metadata, URLs and
registry are unchanged; only the test browser's `.mp4` request is fulfilled
locally. The episode registry test also uses a test-only in-browser mapping of
the verified Sintel source object to `t-82319:tt35653228`; this mapping is never
written to the repository and is not a claim that the episode is playable.

### Full site validation caveat

`npm run test:site` was attempted twice and timed out while reading the account
button's bounding box on the home page. At that moment a parallel worktree
(`cinemax-import-1000`, which must not be touched) was running a CPU-bound
audit, producing a load average above 13 and an unresponsive page main thread.
The site's own checks up to that point passed (homepage, navigation, 38 content
sections). This is an environment-contention failure, not a reproducible
assertion failure; the dedicated player and episode suites passed.

## Languages

- UI: English and Arabic (RTL) are the languages implemented by CINEMAX.
- French UI is not part of the original application and was not invented.
- French media support was verified in the real player: `Français` subtitle
  track loads and renders with LTR direction.
- French remains available in audio/subtitle language handling.

## Known gaps

1. No verified episode video source exists, so no episode is playable and none
   is claimed to be.
2. Episode metadata has no per-episode synopsis, still image or air date; the
   page discloses those missing fields instead of generating them.
3. Series/anime metadata is otherwise complete and identical to the verified
   source data.
4. A future verified episode source only needs an entry in
   `public/data/streaming/episode-sources.json`:
   `{ "titleId:episodeId": [ <verified PlaybackSource> ] }`.

## Git state

- Changes are committed only on `agent4/series-episode-integration` in the
  isolated worktree.
- No push, PR, merge, deploy or change to the original dirty `cinemax-movies`
  worktree has been performed.
- Deployment and merge require explicit approval.
