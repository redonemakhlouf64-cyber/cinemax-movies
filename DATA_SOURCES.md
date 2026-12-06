# Data sources, provenance and safety policy

CINEMAX uses five logical source modules orchestrated by [`data-sources/registry.json`](data-sources/registry.json). The public site ships only normalised generated JSON; raw snapshots stay in the gitignored `.data-cache/`.

## Published totals

| Type | Records |
| --- | ---: |
| Films | 27,610 |
| TV series | 10,567 |
| Anime (SAFE only) | 1,838 |
| **Titles** | **40,015** |
| People | 20,000 discovered from 82,245 credits |
| Genres | 28 |
| Languages | 101 |

The generated dataset checksum recorded in the manifest is `1987af30fc9aa6d4` for the current counts/genre structure.

## Source modules

### 1. `cinemax-movies-data`

- TMDB full movie snapshot via the community Hugging Face mirror (`ada-datadruids/full_tmdb_movies_dataset`).
- TMDB 10k enrichment snapshot and credits snapshot (`gaygaaa/TheMoviesDataset`).
- Films are included only when they have a title, valid release year, overview, poster path and at least 50 votes, and are released.
- Filtering scanned 1,142,342 rows and accepted 27,610 films.
- Fields include TMDB ID, IMDb ID, title, original title, overview, release date, runtime, genres, language, countries, vote average/count, popularity, poster, backdrop, cast, director, writers and studios.
- Credits are Python-style JSON (`None`, single quotes), parsed with JSON5 plus literal normalisation. This fixed a pipeline defect that had produced zero people.

**Licence:** TMDB API Terms of Use; attribution required. Snapshot repository licence does not override TMDB metadata terms.

### 2. `cinemax-tv-data`

- TVmaze show metadata snapshot (CC0 community mirror) joined to IMDb ratings, votes and episode indexes.
- 10,567 series accepted.
- Series include title, overview, year range, poster, language, country, genres, runtime, seasons, episodes, IMDb rating/votes and episode highlights where available.

**Licence:** TVmaze CC0 snapshot with attribution requested; IMDb dataset terms for the joined rating fields.

### 3. `cinemax-anime-data`

- AniList public GraphQL API, 3,000 records fetched for the audit window.
- Conservative three-state policy:
  - **SAFE** — no adult flag, no prohibited genre/tag, adequate metadata. Published.
  - **REVIEW** — sensitive tag or insufficient metadata. Withheld.
  - **REJECTED** — adult flag, hentai/ecchi genre, prohibited tag or explicit metadata. Excluded.

Current audit:

| Status | Records | Public? |
| --- | ---: | --- |
| SAFE | 1,838 | Yes |
| REVIEW | 616 | No |
| REJECTED | 546 | No |

The full moderation log is at `data-sources/cinemax-anime-data/moderation-log.json` and is not bundled into the site. The public summary is `public/data/moderation/summary.json`.

**Licence:** AniList API terms and attribution.

### 4. `cinemax-people-data`

- Derived from the TMDB credits snapshot.
- 82,245 unique people discovered; 20,000 published by credit volume/popularity.
- Person records contain name, image reference, department, credit count and credited roles.
- Title ↔ person links are bidirectional where the person ID is public.
- Biography, birth date and birthplace are **not** present in the licensed source and are therefore omitted. No generated biographies are used.

**Licence:** TMDB API Terms of Use; attribution required.

### 5. `cinemax-media-assets`

- Logical module for image/provenance policy, not a redistributed image store.
- Posters, backdrops and portraits are remote references to the attributed source CDNs.
- Local placeholder SVGs are original CINEMAX assets and are used when an image is absent or fails.
- No IMDb proprietary imagery, logos or icons are used.

## Generated data layout

```
public/data/
  manifest.json            counts, sources, genres, languages, checksum
  home.json                hero and 12 homepage sections
  browse/
    all.json               compact catalogue index
    movie.json
    series.json
    anime.json
  titles/pack-000..511.json       full title records, hash-segmented
  people/pack-000..511.json       full person records, hash-segmented
  people/index.json               compact people index
  people/search/<key>.json        search shards by name word initial
  search/index.json               search shard manifest
  search/<key>.json               title search shards by title word/year initial
  moderation/summary.json
  providers/
    anilist-trailers.json    AniList YouTube trailer ids, keyless and attributed
    tmdb-ids.json            verified TMDB ids for external playback
    tmdb-enrichment.json     optional TMDB official trailers and JustWatch-backed availability
```

Packs use FNV-1a `hash(id) % 512`; the client uses the same constant.

Search shards include every significant word of titles/original titles and release-year initials, so opening search does not download the full 40k-title index. Browse indexes are compact and segmented by type; full records load only for the selected title/person pack.

## Attribution rules

- Source and licence appear on every title page.
- Source names and links appear in the footer and About page.
- Ratings are labelled by source; they are not merged into a fabricated community score.
- CINEMAX is not affiliated with or endorsed by IMDb, TMDB, TVmaze or AniList.

## Known limitations

- Coverage is uneven across years and regions because the snapshots are static.
- “Upcoming & new” reflects the newest records in the snapshot, not a live release calendar.
- Some records lack backdrops, portraits or cast images; the UI falls back or omits them.
- Trailer coverage is partial: AniList supplies trailer ids for many anime; TMDB official trailers and regional availability appear only after the credentialed enrichment job runs.
- The TMDB watch-provider card is regional and powered by JustWatch; it is an availability signal, not proof of a licence or a playable stream.
- The data is for non-commercial demonstration use; review upstream terms before commercial deployment.
