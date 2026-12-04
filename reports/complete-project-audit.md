# CINEMAX complete project audit

Generated: 2026-12-04

## Executive summary

CINEMAX is now an internal streaming catalogue rather than a catalogue that
talks about streaming. Verified open films play inside the site, series detail
pages expose real season and episode metadata, and playback, subtitles,
progress, watchlists and personal lists are all handled by the application.

The honest headline numbers are deliberately separated:

| Measure | Verified value |
| --- | ---: |
| Catalogue titles | **40,015** |
| Films | 27,610 |
| Series | 10,567 |
| Anime displayed as SAFE | **1,838** |
| Anime withheld for review | **616** |
| Anime rejected | **546** |
| People | 20,000 |
| Titles with a verified internal playback source | **26** |
| Verified internal playback sources | 26 |
| Verified subtitle tracks | 15 (all on *Sintel*) |
| Series with IMDb episode metadata | 10,562 of 10,567 |
| Episodes with metadata | **1,013,466** |
| Episodes with verified internal playback | **0** |

This is **not a 60,000-title catalogue** and it does not claim to be. The
verified catalogue is 40,015 titles. It is also **not a fully playable
catalogue**: 26 films have an authorized internal source; the other 39,989
titles, and every episode, show an explicit unavailable state instead of a
fake player or an external watch redirect.

## What was built

### 1. Authorized internal playback

- A provider registry and policy layer under `src/services/streaming/`.
- Playback entries are allowed only when the generated catalogue status is
  `INTERNAL_PLAYBACK_ALLOWED`.
- The browser player supports native HTML5 playback, a verified source picker,
  seek, volume, mute, speed, fullscreen, keyboard shortcuts, retry, error
  messages, resume, local progress and local player preferences.
- No iframe provider is presented as “internal” playback unless it passed the
  policy checks. No unverified URL is turned into a play button.
- The player exposes the source, rights holder, licence, recorded jurisdiction,
  verification date and subtitle availability.

Verified sources:

- 25 Internet Archive films carrying an explicit public-domain mark or CC0
  declaration.
- *Sintel* (Blender Foundation), CC BY 3.0, with attribution.

The licence audit is in `reports/license-audit.md`. The HTTP/range-request
proof for every source is in `reports/internal-source-validation.md`.

### 2. Title availability without false promises

- `WATCH NOW` is rendered only when a title has a verified internal source.
- An unverified title renders `Not currently available for internal playback.`
- Episode rows render an explicit unavailable label; they never link to an
  external player.
- External trailers and external “watch” fallbacks were removed from the
  title and hero actions.
- The licence-evidence link on the watch page now targets the licence text, not
  the media item page.

### 3. Series and episode metadata

- `scripts/build-episodes.py` builds per-series files from the official IMDb
  public episode and title datasets.
- 10,562 series have episode files; 5 series have no matched episode rows and
  show an explicit missing-metadata state.
- The series detail page has a season selector, full episode list for the
  selected season, episode number, title, year, runtime, rating, and a
  season-scoped episode search box.
- Duplicate IMDb episode numbers are preserved as episodes but shown as
  unnumbered instead of producing duplicate `E12` rows.
- 81,907 IMDb specials/TV films have no episode number. They are labelled
  unnumbered rather than silently invented as episode 0.
- Episode metadata is not playback availability. No episode has a verified
  internal source, and the UI says so.

### 4. Subtitles

- Only verified VTT files are exposed.
- *Sintel* has 15 verified tracks: Arabic, English, French, Spanish, German,
  Italian, Portuguese, Turkish, Traditional Chinese, Simplified Chinese,
  Japanese, Korean, Russian, Dutch and Polish.
- The subtitle menu exposes language and format; the player supports styling,
  size, colour, background opacity, position and positive/negative delay.
- Arabic renders with `dir="rtl"`.
- The automated test seeks to a verified Arabic cue and asserts the RTL caption
  is visible.
- No unverified subtitle was imported from a random download mirror. The
  missing-subtitle report is explicit about coverage.

### 5. Search, filters and discovery

- Home now has 29 generated sections (24+ requested), all built from real
  catalogue rows: watchable, public-domain, new films, recent series premieres,
  classics, silent era, period rows, modern, Korean, Turkish, Chinese,
  documentaries, cartoons, subtitled, trending, top films/series, animation,
  anime, international, recent, upcoming, editorial, genres and people.
- No invented “trending score” is shown. Ordering is derived from real source
  popularity/rating/vote fields and is labelled as catalogue ordering.
- Watchable, public-domain, subtitle-language, year-range, genre, language,
  country, decade, rating, type and sort filters are available in Browse.
- Cards show a verified watchable badge only when `isWatchable()` is true.
- Search indexes titles and original titles, year shards and people shards.
  Search results mark verified watchable titles.
- Series pages add season-scoped episode search.

### 6. Personal features

- Watchlist and favourites are separate local lists.
- Continue Watching uses real saved playback positions and durations.
- Recently viewed is recorded on the watch route and rendered on Home.
- Local 1–10 ratings remain local and explicitly non-community.
- Player preferences and progress are stored in `localStorage`.
- The UI discloses that these features are local to the device and are not
  accounts, cross-device sync or server-side moderation.
- The Account panel states that accounts are not configured for this static
  release.

### 7. Moderation boundary

Anime remains strictly moderated:

| Status | Count | Publicly displayed |
| --- | ---: | --- |
| SAFE | **1,838** | yes |
| REVIEW | **616** | no |
| REJECTED | **546** | no |

The importer rejects any non-SAFE anime from the public title packs. The data
validator asserts the SAFE count and blocks unsafe anime publication.

## Validation

### Data validation

`npm run data:validate` produced a passing report with:

- 40,015 unique title IDs, all with posters and provenance.
- 20,000 people, 158,479 valid credit links, 0 orphan credit links.
- 26/26 streaming titles and 26/26 sources valid, HTTPS, licensed and marked
  `INTERNAL_PLAYBACK_ALLOWED`.
- 15/15 subtitles are local WEBVTT files with verified metadata; Arabic exists.
- 10,562 episode files, 1,013,466 episodes, 34,827 seasons.
- 0 episode numbering errors, 0 duplicate episode IDs within a series.
- 0 missing posters; 0 broken person relationships.
- 1 warning: 616 anime items are withheld for review by design.

See `reports/data-validation.md`.

### Browser validation

`npm run test:site` produced **52/52 passing checks** against a production
preview, including:

- Home with 24+ sections and verified watchable badges.
- Internal player renders, media host is HTTPS and allow-listed, and the media
  clock advances.
- Keyboard seek advances playback.
- Subtitle menu exposes 16 choices (off + 15 languages).
- Arabic subtitle is visible at the verified cue with `dir="rtl"`.
- Season selector changes the real episode list; episode search filters it.
- Unplayable series and unverified titles show explicit unavailable states and
  no watch button.
- Watchable and public-domain filters work.
- Search marks watchable results and uses segmented shards.
- Watchlist, local rating, people, 404, mobile and landscape checks pass.
- No page exceptions, console errors or failed app/data requests.

See `reports/validation-report.md` and `reports/validation-results.json`.

Screenshots are in `reports/screenshots/`, including:

- `home-desktop.png`
- `home-mobile.png`
- `player-subtitles-desktop.png`
- `title-playable-desktop.png`
- `series-episodes-desktop.png`
- `browse-watchable-desktop.png`
- `player-mobile.png`
- `player-landscape.png`

## Deployment target

The app is a static React build intended for GitHub Pages at
`https://redonemakhlouf64-cyber.github.io/cinemax-movies/`, with
`BASE_PATH=/cinemax-movies/`. Deep links use the base-aware `404.html` fallback.

## Honest gaps and blocked requirements

These are not hidden behind simulated features:

1. **Catalogue target:** 40,015 titles, not 60,000. No titles were fabricated to
   reach a target.
2. **Playback coverage:** 26 films, not the full catalogue. No copyrighted
   film files are hosted in the repository and no unlicensed source is used.
3. **Episode playback:** 0 of 1,013,466 episodes have an authorized source.
   Episode metadata is real, but playback and subtitle availability are not
   claimed.
4. **Subtitle coverage:** 15 tracks on one film. The Internet Archive subtitle
   downloads were unreliable and were not promoted as verified. Only the
   verified Sintel translations are exposed.
5. **Jurisdiction:** most archive films are recorded as public domain in the
   United States. That is not a global public-domain determination. The player
   discloses the recorded jurisdiction; no geoblocking backend exists on static
   GitHub Pages.
6. **Accounts and server features:** GitHub Pages cannot provide secure
   accounts, private authorization, server-side voting, cross-device progress
   or protected media delivery. Watchlists, favourites, ratings and progress
   are local-only and labelled as such.
7. **Community ratings:** no synthetic aggregate is displayed. Personal ratings
   are local-only.

## Reproduce

```bash
npm run typecheck
npm run build
npm run data:validate
npm run test:site
```

The build writes the static site to `dist/`. The deploy workflow runs lint,
typecheck, the Pages base-path build and uploads `dist/`.
