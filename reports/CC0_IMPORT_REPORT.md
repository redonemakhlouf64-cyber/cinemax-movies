# CC0 import report

Generated: 2026-12-05 · Phase 1, task 3

**Dataset:** [Flightmussy/filmmap-dataset](https://github.com/Flightmussy/filmmap-dataset)
**Licence:** CC0 1.0 (`LICENSE` file read and verified — "CC0 1.0 Universal")
**Catalogue:** unchanged at **40,015 titles** before and after

---

## 1. Headline result

| | Count |
| --- | ---: |
| Dataset rows scanned | 37,259 |
| **Titles enriched** (matched, written) | **16,878** |
| **New productions staged** (NOT in catalogue) | **17,410** |
| Catalogue packs modified | **0** |
| Catalogue size before → after | **40,015 → 40,015** |

Nothing was added to, removed from, or overwritten in `public/data/titles/`.
Enrichment lives in two separate, reviewable files:

| File | Size | Records |
| --- | ---: | ---: |
| `public/data/enrichment/locations.json` | 15.4 MB | 16,878 |
| `public/data/enrichment/new-titles.json` | 15.7 MB | 17,410 |

The original dataset stays in `.data-cache/filmmap/` (gitignored), keeping
input and generated output separate as required.

---

## 2. Row disposition — full accounting

Every one of the 37,259 rows is accounted for. Nothing is dropped silently.

| Disposition | Count |
| --- | ---: |
| Skipped — out-of-scope kind (game 2,164 + manga 380) | 2,544 |
| Skipped — missing/invalid QID | 0 |
| Skipped — QID never resolved by the bridge | 0 |
| Skipped — resolved but carries no IMDb id | 293 |
| Skipped — ambiguous, >1 IMDb id (never guessed) | 133 |
| **Matched to an existing CINEMAX title** | **16,879** → 16,878 after dedup |
| **New — staged, not in catalogue** | **17,410** |
| **Total** | **37,259** ✓ |

`16,879 + 17,410 + 293 + 133 + 2,544 = 37,259`

### Kind breakdown (in-scope only)

| Kind | Count | Mapped to CINEMAX type |
| --- | ---: | --- |
| film | 30,703 | movie |
| tv | 3,614 | series |
| anime | 398 | anime (subject to moderation) |
| **Total in scope** | **34,715** | |

**Games (2,164) and manga (380) were excluded** — the CINEMAX architecture has
no game or manga record type, so importing them would create unusable records.

---

## 3. What was actually enriched

Of the 16,878 matched titles:

| Metric | Count |
| --- | ---: |
| With filming locations | 14,218 |
| — of which **evidence-verified** (`verified_place_slugs`) | **365** |
| — Wikipedia-derived (`wiki_place_slugs`) | 13,853 |
| Countries **filled** (CINEMAX had none) | **88** |
| Countries **already present — left untouched** | **16,238** |

### Fields added (all additive)

`wikidataId`, `wikipedia`, `description`, `sitelinks`, `places`,
`placeTier`, `placeSources`, plus the six moderation fields.

### Fields deliberately NOT touched

CINEMAX already carries `countries`, `originalTitle`, `year`, `genres`,
`releaseDate`. filmmap's values for these are **not** written over richer
existing data — 16,238 records kept their original countries untouched.
`countries` is only filled when CINEMAX had none (88 records), and those are
tagged `countriesSource: "filmmap-dataset"` so provenance is unambiguous.

---

## 4. Trust tiers for locations — not conflated

filmmap-dataset offers two location tiers with very different reliability.
Merging them would overstate how well sourced a location is, so each record
records which tier it came from:

| Tier | Source columns | Records |
| --- | --- | ---: |
| `verified` | `verified_place_slugs` + `verified_source_urls` | 365 |
| `wikipedia` | `wiki_place_slugs` + `wiki_evidence_url` | 13,853 |
| `none` | no place data | 2,660 |

The 365 verified records each carry at least one evidence URL; the validator
errors if a `verified` record has no `placeSources`.

---

## 5. Schema traps found during audit

Three would have produced silently wrong data had they not been caught:

1. **`located_places` / `wiki_places` / `verified_places` are COUNTS, not
   lists.** The actual names live in `place_slugs` / `wiki_place_slugs` /
   `verified_place_slugs`. Reading the count column as a list would have
   stored numbers as place names.
2. **`countries_only` is semicolon-separated**, not pipe-separated — and it
   contains sub-national regions (`Arizona; California; Maine`) as well as
   countries. Splitting on `|` would have produced one giant string.
3. **`filmmap-dataset` has no IMDb column**, and CINEMAX has no QID field.
   No shared key existed at all — see `WIKIDATA_MATCHING_REPORT.md`.

---

## 6. Duplicate prevention

The validator caught a real duplicate: **`t-50907`** appeared twice.

Cause: two distinct Wikidata items (`Q130325444`, `Q131459650`) both resolve
to IMDb `tt13207736`, and both matched the same CINEMAX title.

Resolution: records are deduplicated on CINEMAX id, keeping the entry with the
most evidence (scored on places ×100, +10 wikipedia, +5 description,
+sitelinks, +countries). The discarded QID is logged, not hidden:

```
t-50907: kept Q130325444 (3 places), dropped Q131459650 (1 place)
```

**Result: 16,879 matched → 16,878 unique. Zero duplicate ids.**

No duplicate people were created — the import writes no person records at all.

---

## 7. Content policy enforcement (policy v2.1)

Every record carries all six mandatory fields:

`moderationStatus`, `moderationReason`, `moderationSource`,
`moderationConfidence`, `contentPolicyVersion`, `lastModerationCheck`

### Staged new titles — all held

| Status | Count |
| --- | ---: |
| REVIEW | 17,397 |
| REJECTED | 13 |
| **SAFE** | **0** |
| **Total held from publication** | **17,410** |

**Not one staged record is SAFE.** filmmap-dataset supplies no poster, no age
rating and no content warnings, so artwork screening returns REVIEW and the
record is held. This is the default rule working as specified: *UNKNOWN =
REVIEW, never SAFE.* Missing evidence is not permission to publish.

The 13 REJECTED records tripped hard signals (explicit wording / prohibited
genre or tag) during screening.

### Enrichment records

Screening is recorded but **never changes the host title's own status** — each
carries `hostTitleModerationUnchanged: true`. An existing SAFE title stays
SAFE; an existing REVIEW title stays REVIEW.

### Enforcement

`scripts/validate-data.mjs` now **errors** if any enrichment or staged record
is missing a required field, carries a stale policy version, references an
unknown title, duplicates an id, or is staged with an unexpected status.

---

## 8. Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✓ clean |
| `npm run lint` | ✓ 0 errors (6 pre-existing warnings) |
| `npm run build` | ✓ `titles=40015 people=20000` |
| `npm run data:validate` | ✓ **0 errors**, 1 warning (anime withheld) |
| `npm run test:site` | ✓ **52/52** |
| `npm run test:policy` | 41/42 — see §9 |
| Duplicate title ids | 0 |
| Orphan enrichment references | 0 |
| Catalogue size change | **0** |

---

## 9. Known open item — policy version 2.0 → 2.1

`npm run test:policy` has **one deliberate failure**:

```
FAIL  moderation summary policy version matches — 2.0
```

`public/data/moderation/summary.json` still declares **policyVersion 2.0**,
because the existing catalogue was screened under the old rules. Re-screening
the same 3,000 anime under v2.1 produces:

| | SAFE | REVIEW | REJECTED |
| --- | ---: | ---: | ---: |
| Published (v2.0) | 1,838 | 616 | 546 |
| Re-screened (v2.1) | 1,836 | 620 | 544 |
| Delta | **−2** | +4 | −2 |

The two records that move SAFE → REVIEW are:

| ID | Title | Reason |
| --- | --- | --- |
| `a-113311` | Kakushigoto | synopsis contains the phrase "erotic manga" |
| `a-21078` | Aoharu x Machinegun | synopsis contains the phrase "erotic manga" |

Neither show *is* erotic manga — both are mainstream comedies that merely
**mention** it as a plot device (a character's profession). They are held for
review rather than banned, because a mention is ambiguous and *ambiguous =
REVIEW*.

**Applying this would shrink the published catalogue from 40,015 to 40,013
titles (anime 1,838 → 1,836).** That change has **not** been made: it alters
published counts and needs your approval. See `CINEMAX_INTEGRATION_PLAN.md`.

---

## 10. Reproducing this import

```bash
node scripts/fetch-wikidata-ids.mjs   # QID → IMDb bridge (resumable)
node scripts/import-filmmap.mjs       # writes enrichment/, never the packs
npm run data:validate                 # 0 errors required
npm run test:policy                   # content-policy proof
```

Both scripts are incremental and resumable: the bridge checkpoints every 2,500
records and **never writes a failed batch to cache**, so a retry re-fetches it
rather than locking in bad data.
