# Agent 2 — 30,000 Film & Animation Discovery

Generated: 2026-12-05<br>
Dataset: `data-sources/agent2/discovery/` (30 shards)<br>
Index: `data-sources/agent2/discovery-index.json`<br>
Checkpoint: `data-sources/agent2/discovery-checkpoint.json`

## Result in one line

**30,000 unique, real animation/film metadata records were discovered and deduplicated against the existing 87,227-title catalogue. None is presented as playable: all 30,000 are `NO_SOURCE_FOUND` because no authorised video asset was identified for them.**

This is a discovery dataset, not a claim that 30,000 films can legally be streamed. The verified playable catalogue remains 26 titles.

## Method

1. Read the published catalogue in `public/data/browse/all.json` (87,227 records).
2. Built dedupe keys from:
   - existing TMDB-style IDs (`m-*`),
   - normalised title + release year,
   - 84,990 IMDb IDs found in the published title packs.
3. Streamed the local `.data-cache/tmdb_full.csv` snapshot (1,142,342 rows).
4. Selected released, non-adult rows containing the `Animation` genre, with a valid title, TMDB ID and release year from 1900–2026.
5. Rejected any row matching an existing ID, title/year, or IMDb ID, and rejected duplicates within the batch.
6. Sorted the remaining candidates by TMDB vote count, then popularity, then TMDB ID, and took the first 30,000.
7. Wrote 30 deterministic shards of 1,000 records, plus an index and checkpoint.

No title was typed in by hand. No title was generated to reach a quota. If the eligible pool had been below 30,000, the script would have written fewer records and reported the smaller number.

## Counts

| Metric | Count |
|---|---:|
| TMDB rows scanned | 1,142,342 |
| Rows with `Animation` genre | 57,457 |
| Duplicate animation rows rejected | 7,763 |
| Unique eligible candidates before limit | 45,863 |
| Records selected for the discovery batch | **30,000** |
| Shards written | 30 × 1,000 |
| Existing catalogue titles | 87,227 |
| Existing catalogue IDs used for dedupe | 87,227 |
| Existing title/year keys | 86,787 |
| Existing IMDb IDs used for dedupe | 84,990 |

### Category counts (overlapping)

| Category | Count |
|---|---:|
| Animation | 30,000 |
| Films (`media_type: movie`) | 30,000 |
| Anime (`original_language: ja` or anime genre) | 3,093 |
| Shorts (<40 minutes) | 21,589 |
| Classic animation (before 1970) | 6,125 |
| Documentary animation | 1,036 |
| Family | 3,746 |
| Fantasy | 2,097 |
| Adventure | 1,773 |
| Science fiction | 1,506 |

Categories overlap, so they intentionally do not sum to 30,000. The first batch is animation-first. General non-animation film expansion is not included in this 30,000.

## Metadata completeness

| Field present | Count |
|---|---:|
| Original language | 30,000 |
| Poster URL | 20,212 |
| Overview | 26,609 |
| Runtime | 26,590 |
| IMDb ID | 17,803 |

Every record contains: title ID, canonical title, original title when available, release year, media type, TMDB asset identifier, language, genres, countries, overview, poster/backdrop URLs, votes/popularity, and a playback-audit record. Missing fields are null, not invented.

## Playback status

All 30,000 records carry:

```text
playback_test_status: NO_SOURCE_FOUND
source_media_url_or_internal_storage_key: null
video_format: null
codec: null
measured_width: null
measured_height: null
audio_tracks: []
subtitle_tracks: []
internal_hosting_allowed: false
embedding_allowed: false
```

No title has a watch button, external viewing link, trailer masquerading as a film, or inferred resolution. TMDB IDs and images are metadata/image references only; the TMDB API terms are not a video licence.

## Machine-readable files

```text
data-sources/agent2/discovery-index.json
data-sources/agent2/discovery-checkpoint.json
data-sources/agent2/discovery/shard-000.json
...
data-sources/agent2/discovery/shard-029.json
```

Each shard is a JSON array. The index records the source, counts, categories, shard files, and the first/last title ID of each shard. The dataset is not loaded by the public frontend; it is a sharded research/import source, not a 30,000-record browser payload.

## Honest limitations

- These are **metadata discoveries**, not rights clearances and not playable titles.
- Many are obscure, low-vote titles. That is expected in a deduplicated supplement; they are real TMDB records, not fabricated entries.
- The batch is animation-first. It does not contain 30,000 newly discovered live-action films.
- No source URL, licence, resolution, audio track, or subtitle was invented for these records.
- A future batch can continue from the remaining 15,863 eligible candidates and/or add a non-animation film pipeline.
- The dataset should not be merged into the public catalogue unless each title gets a separate, verified playable source and the catalogue owner approves the import.

## Acceptance check

- [x] 30,000 unique records
- [x] deduplicated against the existing catalogue
- [x] sharded, not one browser JSON
- [x] reproducible generator: `scripts/agent2-discover.mjs`
- [x] resumable checkpoint
- [x] no invented titles
- [x] no fake playback links
- [x] no unsupported HD/4K claims
- [x] 0 records falsely presented as playable
