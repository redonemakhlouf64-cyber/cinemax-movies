# Data Extraction Report

Generated: 2026-12-04
Honesty statement: this mission **characterised and verified** external datasets — record counts, schemas, licences and provenance — and performed small confirming extractions against the live raw files. It did **not** bulk-import anything into CINEMAX. No CINEMAX data file, component, or route was modified. Import is specified in `CINEMAX_INTEGRATION_PLAN.md`.

---

## 1. Extractions actually performed

### 1.1 `filmmap-dataset` — `productions.csv`

Fetched live from `raw.githubusercontent.com`:

- Header row retrieved (26 columns).
- Row count obtained: **37,259 productions** (37,260 lines including header), matching the README's stated 37,259.

Header as extracted:

```
qid,name,kind,year,end_year,years,relation,source_work,source_work_wikipedia,
series,sitelinks,located_places,place_slugs,wiki_places,wiki_place_slugs,
wiki_evidence_url,wiki_evidence_source,countries_only,countries_only_per_wikipedia,
description,wikipedia,wikidata,url,verified_places,verified_place_slugs,verified_source_urls
```

Sample records extracted:

| qid | name | kind | year | wikidata |
| --- | --- | --- | --- | --- |
| Q49740 | Minecraft | game | 2011 | https://www.wikidata.org/wiki/Q49740 |
| Q23572 | Game of Thrones | tv | 2011–2019 | https://www.wikidata.org/wiki/Q23572 |

Both records confirmed to carry a `qid` join key and a `wikipedia`/`wikidata` link — the cross-provider matching path CINEMAX needs.

### 1.2 `rightsatlas` — film dossier index and schema

- Directory listing of `data/films/` obtained: **162 JSON dossiers**.
- Full dossier `all-quiet-on-the-western-front-1930.json` retrieved and parsed.
- Schema extracted (top-level keys): `id`, `title`, `year`, `country`, `last_verified`, `layers`, `watch`, `editorial`, `faq`, `byline`.
- Layer structure confirmed: `print` and `score` layers each carry `status` + an `evidence` array of `{type, note, source, url}`.
- Confirmed evidence entries cite primary sources (US Copyright Office duration FAQ; Duke Center for the Study of the Public Domain, Public Domain Day 2026).

**Not extracted:** the dossier content itself. No licence permits reuse (see `LICENSE_AND_PERMISSION_AUDIT.md` §2.2).

### 1.3 `awesome-public-datasets` — index entries

README fetched and the `Entertainment` section parsed. Entries extracted as candidate leads:

- Anime Filler Episodes (13 long-running anime) — HuggingFace
- My Kids TV age-graded children's film & series catalog
- RightsAtlas: Films Entering the US Public Domain (Class of 1931)
- Filming Locations of the World (the filmmap dataset above)
- Geospatial Wikidata Dataset (17M OpenStreetMap elements linked to Wikidata)

### 1.4 CINEMAX's current sources — read from the build scripts

Parsed `scripts/fetch-datasets.mjs`, `scripts/import-movies.mjs` and `config/*.json` to establish the **existing** ingestion baseline, so nothing proposed here duplicates it:

| Source | Used for |
| --- | --- |
| `datasets.imdbws.com` — `title.basics.tsv.gz`, `title.episode.tsv.gz` | Titles, 1,013,466 episodes |
| HuggingFace `ada-datadruids/full_tmdb_movies_dataset` (v11 CSV) | Movie metadata |
| HuggingFace `bloc4488/TMDB-all-movies` (10k CSV) | Movie metadata |
| HuggingFace `gaygaaa/TheMoviesDataset` (`credits.csv`) | Cast & crew |
| HuggingFace `LeData/media-metadata-tvmaze-shows` (parquet) | Show metadata |
| `quantavil.github.io/imdb-dataset` (`titles.json.gz`) | Titles |
| `graphql.anilist.co` | Anime (SAFE 1,838 / REVIEW 616 / REJECTED 546) |
| `archive.org/metadata/` | Per-item playback verification (26 verified) |
| `download.blender.org`, `media.xiph.org` | Sintel subtitle sources (15 tracks) |
| TMDB | Artwork, with attribution |

---

## 2. Gap analysis — what extraction is still missing

| Gap | Current state | Extraction needed |
| --- | --- | --- |
| Actor portraits | **0 licensed portrait sources** | Wikimedia Commons API, one image per person, with `image_by` + `image_licence` |
| Person biography / birth date | Not ingested | Wikidata API (CC0) |
| Episode stills | Not ingested | TVmaze API images |
| Subtitles | 15 verified tracks (Sintel only) | OpenSubtitles API — needs a key |
| Filming locations | Not present | `filmmap-dataset` `productions.csv` (CC0) — ready |
| Rigorous PD rights evidence | 26 items, per-item checks | RightsAtlas *methodology* (not its data) |

---

## 3. What was explicitly not done

- No bulk download of any multi-gigabyte dataset.
- No unlicensed data written into `public/data/`.
- No changes to `src/`, `config/`, or any CINEMAX data pack.
- No Next.js code introduced; React/Vite architecture untouched.
- GitHub Pages remains the deployment target; no Cloudflare resource created.
- No repository outside `cinemax-movies` was modified.

## 4. Verification status

| Claim | Evidence |
| --- | --- |
| filmmap is CC0 | `LICENSE` file downloaded and read |
| filmmap has 37,259 productions | CSV line count from live raw file |
| filmmap carries a Wikidata join key | Header + two sample rows |
| RightsAtlas has 162 dossiers | Directory listing via GitHub API |
| RightsAtlas requires evidence for PD claims | Full dossier JSON retrieved and parsed |
| No Cloudflare Next.js API exists | Namespace search over 3,079 Cloudflare tools, zero matches |
| CINEMAX stays on GitHub Pages | No deploy performed; `deploy.yml` unchanged |

## 5. Phase 1 extraction results (2026-12-05)

Extraction moved from assessment to execution.

### Actually extracted

| Dataset | Rows read | Usable | Output |
| --- | ---: | ---: | --- |
| `filmmap-dataset/productions.csv` | 37,259 | 34,715 in-scope | `enrichment/locations.json` + `enrichment/new-titles.json` |
| `filmmap-dataset/filming-locations.csv` | 37,350 | 0 | **not ingested** — see below |
| Wikidata `P345` (IMDb ids) | 34,715 QIDs | 34,422 | `.data-cache/filmmap/qid-imdb.json` |

### Fields successfully extracted and written

`wikidataId`, `imdbId`, `wikipedia`, `description`, `sitelinks`, `places`,
`placeTier`, `placeSources`, `countries` (only where CINEMAX had none), plus
the six mandatory moderation fields.

### Explicitly NOT extracted

| Item | Reason |
| --- | --- |
| `filming-locations.csv` (20 MB) | Superseded by `*_place_slugs` in productions.csv; ingesting both would duplicate location data with no added provenance |
| Games (2,164) and manga (380) | No corresponding record type in the CINEMAX architecture |
| Titles with no IMDb id (293) | Unmatchable; not force-joined |
| Ambiguous QIDs (133) | Multiple IMDb candidates — guessing is forbidden |
| Any IMDb page content | Scraping IMDb remains prohibited |
| Original-title values | filmmap has no original-title column; nothing invented |

### Known extraction gaps that remain open

| Gap | Status |
| --- | --- |
| 1,903 CINEMAX titles lack `imdbId` | Structurally unmatchable via this route |
| Actor portraits from Wikimedia Commons | Pipeline written, **0 applied** — see `PORTRAIT_PIPELINE_REPORT.md` |
| Subtitles for 25 of 26 playable titles | Blocked on OpenSubtitles key + licence policy |
| Country names vs sub-national regions | `countries_only` mixes both (e.g. `Arizona`); only used to fill genuinely empty fields |

### Verification

| Claim | Evidence |
| --- | --- |
| Import wrote 16,878 unique records | `data:validate` duplicate-id check passes |
| Catalogue unchanged at 40,015 | `build` postbuild output + validator assertion |
| All staged records held | 17,397 REVIEW + 13 REJECTED, **0 SAFE** |
| No orphan references | Validator cross-checks every id against the catalogue |
