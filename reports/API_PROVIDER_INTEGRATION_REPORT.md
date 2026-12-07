# API & provider integration report

Generated: 2026-12-05
Registry: `data-sources/registry.json` (v2.0.0) · Playback: `public/data/streaming/catalog.json`

---

## 1. Provider registry at a glance

| # | Provider | Used for | Auth | Licence | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | **TMDB** (snapshot) | movies, people, images | none (snapshot) | TMDB API Terms of Use | ✅ integrated |
| 2 | **TVmaze** (CC0 mirror) | series, episodes | none | CC0 1.0, attribution requested | ✅ integrated |
| 3 | **IMDb datasets** | ratings, votes, episode index | none | **personal / non-commercial** | ⚠️ integrated, restricted |
| 4 | **AniList** GraphQL | anime | none (public API) | API Terms, attribution required | ✅ integrated |
| 5 | **Wikidata** | QID → IMDb bridge | none | CC0 1.0 | ✅ integrated (34,715 QIDs) |
| 6 | **Wikimedia Commons** | portraits | none | per-file, mixed | 🔧 pipeline built, 0 applied |
| 7 | **Internet Archive** | internal playback | none | per-item PD / CC | ✅ 25 sources |
| 8 | **Blender open movies** | playback + subtitles | none | CC BY 3.0 | ✅ 1 source, 15 tracks |
| 9 | **OpenSubtitles** | subtitles | API key | per-file, mixed | ⛔ **blocked**, gate closed |
| 10 | **filmmap (CC0)** | filming locations | none | CC0 | ✅ 23,560 records |
| 11 | **TMDB image service** | posters, backdrops | none | images referenced, not redistributed | ✅ integrated |

---

## 2. Per-provider detail

### 2.1 TMDB — movies, people, artwork

| | |
| --- | --- |
| API URL | `https://api.themoviedb.org/3/` (not used at runtime) |
| Data path | local snapshot (2023 export via community mirror) |
| Auth | none for the snapshot |
| Rate limits | n/a (no live calls) |
| Data licence | TMDB API Terms of Use |
| Image licence | images remain property of rights holders — **referenced, not redistributed** |
| Commercial use | subject to TMDB terms |
| Endpoints used | offline CSV: `tmdb_full.csv` (1,142,342 rows), `tmdb10k.csv` |
| Freshness | **2023 snapshot — stale for 2025/2026** |
| Attribution | required, recorded in `provenance` |

**Restriction:** a fresh pull needs a TMDB API key. The owner supplied a v3 key on 2026-12-06; it is used by server-side resolution only and is never placed in the browser bundle. See `reports/TMDB_NEXSTREAM_EXECUTION.md`.

### 2.2 TVmaze — series and episodes

| | |
| --- | --- |
| API URL | `https://api.tvmaze.com/` |
| Data path | `tvmaze.parquet` (88,297 rows) via CC0 community mirror |
| Auth | none |
| Rate limits | 20 req/s on the live API (not currently hit) |
| Data licence | **CC0 1.0 snapshot**, TVmaze attribution requested |
| Image licence | images remain property of rights holders |
| Commercial use | CC0 permits it; images do not |
| Endpoints used | offline parquet only |
| Freshness | snapshot date recorded in registry |

### 2.3 IMDb datasets — ratings and episode index ⚠️

| | |
| --- | --- |
| Source | `title.basics.tsv.gz` (231 MB), `title.episode.tsv.gz`, `titles.json.gz` |
| Auth | none (public download) |
| **Licence** | **personal / non-commercial use only** |
| Pipeline code licence | GPL-3.0 |

> **Material restriction.** IMDb's datasets are explicitly licensed for
> personal and non-commercial use. CINEMAX currently uses them for ratings,
> vote counts and the episode index (835,947 episodes). This is recorded here
> rather than glossed over: **any commercial deployment of CINEMAX must either
> replace the IMDb-derived fields or obtain a separate licence.**

### 2.4 AniList — anime

| | |
| --- | --- |
| API URL | `https://graphql.anilist.co` |
| Auth | none for public queries |
| Rate limits | ~90 requests/minute (respected; batched) |
| Data licence | AniList API Terms of Use — **attribution required** |
| Image licence | AniList CDN images — rights holders retain ownership |
| Commercial use | subject to AniList terms |
| Endpoints used | `Page { media }` with genre/type filters |
| Freshness | live at last fetch |

Attribution is carried in every anime record's `provenance`.

### 2.5 Wikidata — the QID → IMDb bridge

| | |
| --- | --- |
| API URL | `https://www.wikidata.org/w/api.php` |
| Auth | none |
| Rate limits | ~200 requests/second for anonymous clients; the resolver batches conservatively |
| Data licence | **CC0 1.0** (public domain dedication) |
| Freshness | live |
| Result | 34,715 QIDs resolved → 34,422 with IMDb (99.16%), 133 ambiguous skipped |

**Ambiguous QIDs (>1 IMDb id) are skipped, never guessed.** This is the
correctness control for the bridge: a wrong IMDb id would attach the wrong
film to a record.

### 2.6 Wikimedia Commons — portraits 🔧

| | |
| --- | --- |
| API URL | `https://commons.wikimedia.org/w/api.php` |
| Auth | none |
| Rate limits | conservative batching |
| Data licence | **per-file, mixed** (PD-old, CC BY-SA, GFDL, some non-free) |
| Status | pipeline written, **0 images applied** |

Every file's licence and author must be read from its own file page before use.
See `ACTOR_PORTRAIT_REPORT.md`.

### 2.7 Internet Archive — internal playback

| | |
| --- | --- |
| API URL | `https://archive.org/` |
| Auth | none |
| Data licence | per-item public-domain mark or CC licence, recorded in item metadata |
| Image licence | item-derived |
| Endpoints used | item metadata, file listing, ranged file download |
| Result | **25 playable sources**, all `INTERNAL_PLAYBACK_ALLOWED` |

Per-item evidence recorded: `itemUrl`, `metadataLicense`, `fileMd5`,
`fileSize`, `httpStatus: 206`, `finalUrl`.

### 2.8 Blender open movies — playback + subtitles

| | |
| --- | --- |
| Endpoint | `https://durian.blender.org/`, `https://download.blender.org/durian/subs/` |
| Licence | **CC BY 3.0**, attribution to Blender Foundation |
| Permitted use | streaming, embedding, subtitles, attribution |
| Result | 1 playable source (Sintel), **15 subtitle tracks** |

### 2.9 OpenSubtitles ⛔

| | |
| --- | --- |
| API URL | `https://api.opensubtitles.com/api/v1` |
| Auth | **API key required — not present** |
| Data licence | per-file, mixed |
| Status | adapter written, **licence gate defaults to reject** |

Two locks, both closed: missing `OPENSUBTITLES_API_KEY` and missing
`OPENSUBTITLES_ALLOWED_LICENCES`. See `SUBTITLE_COVERAGE_REPORT.md`.

### 2.10 filmmap (CC0) — filming locations

| | |
| --- | --- |
| Repository | `Flightmussy/filmmap-dataset` |
| Licence | **CC0 1.0** |
| Rows | 37,259 productions |
| Result | 23,560 records enriched into the catalogue |
| Locations | 479 evidence-verified, 18,841 Wikipedia-derived |

**Evidence-verified and Wikipedia-derived locations are kept in separate trust
tiers** and never merged into a single "verified" claim.

---

## 3. Unified registry — fields carried for every provider

| Field | Purpose |
| --- | --- |
| `apiUrl` / `endpoint` | where the data comes from |
| `auth` | whether credentials are needed |
| `rateLimit` | request ceiling, respected in batching |
| `license` / `licenseUrl` | data licence, resolvable |
| `imageLicense` | artwork licence, tracked separately from data |
| `commercialUse` | whether commercial use is permitted |
| `endpoints` | which operations are actually used |
| `freshness` | snapshot date or live status |
| `errorHandling` | batch retry, skip-on-failure, never-partial-write |
| `attribution` | what must be displayed |

---

## 4. Rate limiting and parallelism

| Provider | Strategy |
| --- | --- |
| Wikidata resolver | batched queries, resumable cache (`.data-cache/filmmap/qid-imdb.json`), failed batches **not** cached as resolved |
| AniList | sequential with backoff; ~90 req/min ceiling |
| TVmaze / TMDB / IMDb | **no live calls** — offline snapshots |
| Commons portraits | dry-run only; no bulk fetch yet |
| Internet Archive | metadata only at build; media fetched by the browser |

A fixed bug worth noting: failed resolver batches were once cached as if
resolved, permanently losing those QIDs. The cache now records failure
separately, so a retry actually retries.

---

## 5. Attribution handling

Every published record carries a `provenance` block:

```json
{ "source": "...", "sourceName": "...", "license": "...", "sourceUrl": "..." }
```

Required attributions — TMDB, TVmaze, AniList, IMDb, Blender Foundation, Internet Archive —
are declared in `data-sources/registry.json` and surfaced on detail pages via
the attribution panel (`details.attribution`).

---

## 6. What was deliberately NOT integrated

| Provider | Why not |
| --- | --- |
| Any pirate streaming index | explicitly forbidden; no such code exists |
| IMDb web pages | scraping violates their terms; only official datasets used |
| YouTube / Vimeo embeds | would send visitors off-site and needs per-video rights |
| Supabase | would require account credentials that were not supplied |
| TMDB live API | snapshot already on disk; a key was not supplied |

**No credential was invented. No access control was bypassed. No protected
service was scraped.**

---

## 7. Recommendations

1. **Resolve the IMDb non-commercial restriction** before any commercial use —
   this is the single largest licensing exposure in the stack.
2. **Add a fresh TMDB pull** (needs a free API key) to unlock 2025–2026 titles.
3. **Keep TVmaze CC0 attribution** visible even though CC0 does not require it —
   it is requested by the provider.
4. **Run the Commons portrait dry-run at scale** before applying anything.
5. **Leave the OpenSubtitles gate closed** until a licence allow-list exists.
6. **Record snapshot dates** for every offline dataset so staleness is visible.

---

## 8. Reproducing

```bash
python3 -c "import json;r=json.load(open('data-sources/registry.json'));[print(s['id'],[u['license'] for u in s['upstream']]) for s in r['sources']]"
npm run data:validate
```
