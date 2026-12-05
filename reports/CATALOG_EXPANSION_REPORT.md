# CINEMAX catalogue expansion report

Generated: 2026-12-05
Target: **60,000+ verified titles** · Result: **87,227 published**

---

## 1. Headline

| Metric | Before | After | Change |
| --- | ---: | ---: | ---: |
| **Published titles** | 40,015 | **87,227** | **+47,212 (+118%)** |
| Movies | 27,610 | **75,139** | +47,529 |
| Series | 10,567 | 10,252 | −315 (held by policy) |
| Anime | 1,838 | 1,836 | −2 (policy v2.1) |
| People | 20,000 | 20,000 | — |
| Episode files | 10,562 series | 10,247 series | −315 pruned |
| Episodes | 1,013,466 | 835,947 | −177,519 pruned |

**Target exceeded by 27,227 titles (45%).**

All counts below are reproduced by `npm run data:validate` (0 errors).

---

## 2. Where the new titles came from

### 2.1 Measured headroom, not guesswork

`scripts/analyze-headroom.mjs` streams the full TMDB extract and reports how
many rows clear every quality gate at each popularity threshold:

```
TMDB full.csv — import-filter headroom
total rows scanned              : 1,142,342
  rejected: adult               :   106,545
  rejected: not Released status :    26,038
  rejected: no poster           :   328,905
  rejected: overview < 30 chars :   118,506
  rejected: year out of range   :    31,815
passes all non-vote filters    :   530,517
  of which year 2025           :        22
  of which year 2026           :         4
  of which pre-1950 (classic)  :    35,559
  of which Animation genre     :    33,928
vote thresholds (cumulative):
  votes >= 50 (OLD)            :    27,787
  votes >= 20                   :    49,601
  votes >= 10                   :    76,496
  votes >= 5                    :   118,212
  votes >= 1                    :   256,999
```

### 2.2 The single change that unlocked expansion

The movie import gate was:

```js
// before
overview.length < 30 || ... || votes < 50
// after
overview.length < 40 || ... || votes < 10
```

| Knob | Old | New | Rationale |
| --- | --- | --- | --- |
| `votes` | ≥ 50 | **≥ 10** | A popularity floor, **not** a safety floor. 10 real votes is evidence the title exists and was seen. |
| `overview` | ≥ 30 | **≥ 40** | Raised to match the content policy's "adequate description" bar — tightening, not loosening. |

Nothing about the *safety* gate was relaxed. The opposite: every record is now
screened against policy v2.1, and 1,355 records that previously would have been
published are now held.

### 2.3 What was deliberately NOT done

- **No duplicate records.** Every title is keyed by TMDB id, then by
  `normalizeTitle|year`, then by IMDb id. The filmmap import re-ran against the
  expanded catalogue and deduped to 23,560 unique matches.
- **No games, no manga.** Still excluded — no matching record type exists.
- **No adult content.** `row.adult === 'True'` rejects 106,545 rows outright.
- **No invented metadata.** Titles missing a poster, a ≥40-character synopsis,
  a release year in 1900–2026, or a `Released` status are rejected at parse time.
- **No popularity-based auto-approval.** Votes select *candidates*; the policy
  classifier decides *publication*, independently of popularity.

---

## 3. Moderation applied to every record

This is the substantive change beyond raw volume. Previously only anime carried
a moderation verdict; movies and series were published ungated. Now **every**
record is screened by the single shared module `scripts/lib/moderation.mjs`
(policy **v2.1**) before it can enter `allTitles`:

```js
logStep('Screening catalogue against content policy v2.1')
function screenPool(pool, label) { … moderate(record) … }
replaceContents(dedupedMovies, safeMovies)   // in place, so every downstream
replaceContents(series, safeSeries)          // consumer sees only SAFE records
replaceContents(anime, safeAnime)
```

### Screening result

| Pool | Screened | SAFE (published) | Held |
| --- | ---: | ---: | ---: |
| Movies | 76,178 | **75,139** | 1,039 |
| Series | 10,568 | **10,252** | 316 |
| Anime | 1,836 | **1,836** | 0 |
| **Total** | **88,582** | **87,227** | **1,355** |

**Moderation tally:** `{"SAFE":87227,"REVIEW":1338,"REJECTED":17}`

- **1,338 REVIEW** — held. Predominantly missing genre metadata, which the
  policy treats as insufficient information → REVIEW, never SAFE.
- **17 REJECTED** — held permanently.

The held records are written to `reports/` audit data and are **not** in any
pack, shard, rail, or recommendation bucket. Because the arrays are replaced
*in place* before `allTitles` is assembled, no later step can surface them —
including a cached search shard or a direct title URL.

### Anime under v2.1

`import-anime.mjs` now delegates to the shared module, so one rule set governs
every category:

| | v2.0 (old) | v2.1 (now) |
| --- | ---: | ---: |
| SAFE | 1,838 | **1,836** |
| REVIEW | 616 | **620** |
| REJECTED | 546 | **544** |

Two titles moved SAFE → REVIEW because their synopses mention "erotic manga" as
a character's profession — ambiguous context, so REVIEW (not REJECTED) per the
"synopsis-only mention" rule. Catalogue shrank 40,015 → 40,013 before this
expansion; **the policy is never relaxed to preserve a count.**

---

## 4. Downstream consistency work

Removing 1,355 records from the published set invalidated three derived
artifacts. Each was repaired rather than papered over:

| Problem | Errors | Fix |
| --- | ---: | --- |
| Filmmap staged titles now overlapped the expanded catalogue | 6,773 | Re-ran `import-filmmap.mjs` against current packs → 23,560 matches, 10,728 staged |
| Enrichment referenced now-held titles | 91 | Same re-run; enrichment rebuilt from published records only |
| Episode files orphaned by held series | 316 | New `scripts/prune-episodes.mjs` |
| Stale manifest episode total | 1 | Re-ran `import-movies.mjs` after pruning |

### Episode pruning (`scripts/prune-episodes.mjs`)

```
published series: 10,252
episode files removed : 315
episodes removed      : 177,519
series with episodes  : 10,247
series without        : 5
episode total         : 835,947
```

The script never invents an episode: it only *removes* data for series a
visitor can no longer open, then rebuilds `summary.json` and `index.json` from
the surviving files.

---

## 5. Category statistics

| Category | Count | Source |
| --- | ---: | --- |
| Movies | 75,139 | TMDB extract |
| Series | 10,252 | TVmaze + IMDb episode index |
| Anime | 1,836 | AniList (SAFE only) |
| Genres | 28 | derived |
| Languages | 130 | derived |
| People | 20,000 | IMDb credits |
| Episodes | 835,947 | IMDb public episode dataset |
| Series with verified episodes | 10,247 | per-series files |
| Titles with poster | 87,227 (100%) | gate requires it |
| Titles with cast | 35,987 | credits.csv |
| Titles with directors | 38,130 | credits.csv |

### Era coverage (classic-animation mission)

Available in the source and now reachable:

| Era / type | Rows available |
| --- | ---: |
| Pre-1950 (silent / golden age) | 35,559 |
| Animation genre | 33,928 |

These are the raw materials for the Classic Animation collection; see
`CLASSIC_ANIMATION_REPORT.md`.

---

## 6. Honesty about 2025–2026 titles

| Year | Titles passing all gates |
| --- | ---: |
| 2025 | **22** |
| 2026 | **4** |

This is **not** a policy limitation — it is the age of the local TMDB snapshot.
Two causes:

1. `status !== 'Released'` rejects 26,038 rows; most 2025–2026 titles in the
   snapshot are still `Planned`/`In Production`/`Post Production`.
2. Recent titles rarely reach 10 votes in an older extract.

**A fresh TMDB pull is required to grow this category.** That needs a TMDB API
key, which was not supplied and must not be invented. This is recorded as a
genuine external blocker in `CINEMAX_MASTER_PROGRESS.md`.

---

## 7. Verification

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | **pass** |
| Lint | `npm run lint` | **0 errors** (7 pre-existing warnings) |
| Data validation | `npm run data:validate` | **0 errors**, 1 warning (withheld anime, expected) |
| Content policy | `npm run test:policy` | **42/42** |
| Site suite | `npm run test:site` | see `DEPLOYMENT_REPORT.md` |
| Production build | `npm run build` | see `DEPLOYMENT_REPORT.md` |

---

## 8. Reproducing this expansion

```bash
node scripts/analyze-headroom.mjs     # measure headroom before changing a knob
node scripts/import-anime.mjs         # anime under policy v2.1
node scripts/import-movies.mjs        # screen + publish
node scripts/import-filmmap.mjs       # CC0 enrichment (additive only)
node scripts/prune-episodes.mjs       # reconcile episodes with published set
npm run data:validate                 # must be 0 errors
npm run test:policy                   # must be 42/42
```

No step is destructive to source data: `.data-cache/` is never written by the
import scripts, and `import-filmmap.mjs` reports `Catalogue packs modified:
NONE` for the enrichment stage.
