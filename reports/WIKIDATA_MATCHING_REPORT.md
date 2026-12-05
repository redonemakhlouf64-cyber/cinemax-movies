# Wikidata matching report

Generated: 2026-12-05 · Phase 1, task 3

## 1. The problem — no shared key existed

CINEMAX and filmmap-dataset had **no common identifier at all**:

| | Identifier held | Missing |
| --- | --- | --- |
| CINEMAX titles | `imdbId` (e.g. `tt0119698`) | no Wikidata QID |
| filmmap-dataset | `qid` (e.g. `Q79870`) | **no IMDb column** |

Verified by inspecting all 26 dataset columns — there is no `imdb*` field, and
no `imdb` substring anywhere in the header:

```
qid, name, kind, year, end_year, years, relation, source_work,
source_work_wikipedia, series, sitelinks, located_places, place_slugs,
wiki_places, wiki_place_slugs, wiki_evidence_url, wiki_evidence_source,
countries_only, countries_only_per_wikipedia, description, wikipedia,
wikidata, url, verified_places, verified_place_slugs, verified_source_urls
```

Joining on title + year was rejected as unsafe: fuzzy title matching across
40,015 records produces silent false positives, and the brief forbids
inventing matches. The only honest option was to **build a bridge**.

## 2. The bridge — Wikidata `P345`

Wikidata stores IMDb ids on items under property **`P345` (IMDb ID)**. A test
call confirmed it works:

```
Q23572 → tt0944947   (Game of Thrones)
Q49740 → tt2011970
```

`scripts/fetch-wikidata-ids.mjs` resolves every in-scope QID:

- **50 QIDs per request** (`wbgetentities` maximum) — 695 requests total
- Polite rate limiting (750 ms between batches) with 429 backoff
- **Resumable**: checkpoints every 2,500 records
- **Never writes a failed batch to cache** — a failed QID stays pending and is
  re-fetched on the next run, rather than being locked in as "resolved with no
  IMDb id". This bug was found and fixed during execution; without the fix a
  resumed run would have silently corrupted the join.

## 3. Results — all 34,715 targets resolved

| Metric | Count | Share |
| --- | ---: | ---: |
| In-scope QIDs (film + tv + anime) | 34,715 | 100% |
| Resolved to **≥1 IMDb id** | **34,422** | **99.16%** |
| Resolved but **no IMDb id** exists | 293 | 0.84% |
| **Ambiguous (>1 IMDb id) — skipped** | **133** | 0.38% |
| Unresolved / failed | **0** | 0% |

Bridge hit rate: **99.16%**.

### Never guessed

The 133 ambiguous QIDs were **skipped, not guessed**. Each resolves to more
than one IMDb id, so any automatic pick would risk joining the wrong title.
Examples logged:

| QID | Title | IMDb candidates |
| --- | --- | --- |
| `Q2744` | The X-Files | `tt0106179`, `tt4370492` |
| `Q477916` | Dragon Ball Z | multiple |

These are recorded in `.data-cache/filmmap/import-summary.json` as
`unmatchedExamples` for manual review.

## 4. Matching against the CINEMAX catalogue

| Metric | Count |
| --- | ---: |
| CINEMAX titles scanned | 40,015 |
| CINEMAX titles **carrying an `imdbId`** | **38,112** |
| CINEMAX titles with no `imdbId` (unmatchable) | 1,903 |
| Bridge QIDs with an IMDb id | 34,422 |
| **Matched → enriched** | **16,879** → 16,878 after dedup |
| **Not in CINEMAX → staged** | **17,410** |

Match rate against matchable CINEMAX titles: **16,879 / 38,112 = 44.3%**.

### Why only 44%?

filmmap-dataset is built from Wikipedia/Wikidata filming-location and
production data, which skews toward:

- well-documented productions with Wikipedia articles
- titles with known filming locations
- English-language and Western cinema

CINEMAX's 40,015 titles come from TMDB and include long-tail, recent and
non-Western titles that often have thin Wikidata representation. A 44% overlap
between two independently sourced catalogues is plausible, not a defect.

The 1,903 CINEMAX titles without an `imdbId` are structurally unmatchable by
this route and were not force-matched.

## 5. Duplicate id collision

One genuine collision was found and resolved:

```
t-50907  ← tt13207736
  Q130325444 (kind=tv,   3 places)  ← KEPT
  Q131459650 (kind=film, 1 place)   ← dropped, logged
```

Two distinct Wikidata items share one IMDb id (a film and its TV adaptation).
The richer record (more evidence) is kept; the discarded QID is written to the
summary rather than silently dropped.

**After dedup: 16,878 unique enrichment records, 0 duplicate ids.**

## 6. Quality gates applied

A match is only accepted when **all** of the following hold:

1. QID matches `^Q\d+$` — no malformed ids
2. QID was actually resolved by the bridge (never assumed)
3. Exactly **one** IMDb id — ambiguous is skipped
4. That IMDb id exists in the CINEMAX index
5. Resulting CINEMAX id is unique — deduplicated on collision

Nothing is invented: a record is only written when the source states the value,
and every output record carries `wikidataId`, `imdbId`, its `source` block with
the CC0 licence, and the six moderation fields.

## 7. Reproducibility

```bash
node scripts/fetch-wikidata-ids.mjs   # resumable; safe to re-run
node scripts/import-filmmap.mjs       # idempotent; rewrites enrichment/
npm run data:validate                 # 0 errors
```

Re-running either script is safe: the bridge skips already-resolved QIDs, and
the import rebuilds both output files from scratch each time.

Cache location: `.data-cache/filmmap/qid-imdb.json` (gitignored, 34,715
entries). No API key is required for the Wikidata API, and none is stored.
