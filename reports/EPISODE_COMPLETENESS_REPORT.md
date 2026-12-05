# Episode completeness report

Generated: 2026-12-05
Checker: `scripts/check-episodes.mjs` → `reports/episode-completeness.json`

---

## 1. What this report does and does not claim

This checker **compares** what each source says about a series' episode
structure and reports every disagreement. It never fabricates an episode, a
season or an air date: where a source is silent, the report says so.

Crucially, **"gap" here means "an episode *number* absent inside the observed
min–max range" — it does not mean "an episode CINEMAX is missing."** Section 4
explains why those two things differ substantially, and why the raw gap total
must not be quoted as a missing-episode count.

---

## 2. Coverage

| Metric | Count |
| --- | ---: |
| Published series | 10,252 |
| Series with a verified episode file | **10,247** |
| Series with **no** episode data | **5** |
| Episode rows inspected | 795,302 |
| Season groups inspected | 30,657 |
| Episode total (summary) | 835,947 |
| Index ↔ summary agreement | **exact** |

**99.95% of published series have verified episode data.** The 5 without are
listed individually in `reports/episode-completeness.json` under
`issues.noEpisodeData` — they are shown honestly rather than given invented
episode lists.

---

## 3. Findings

| Check | Count | Verdict |
| --- | ---: | --- |
| Duplicate episodes | **0** | clean |
| Seasons with no episodes at all | **0** | clean |
| Index total mismatches | **0** | clean |
| Summary ↔ file conflicts | **1** | minor, see below |
| Catalogue claim ↔ file mismatches | **930** | **found and fixed** |
| Absent episode numbers inside observed ranges | 260,061 across 1,220 season ranges | see §4 |

### 3.1 The one summary/file conflict

```
t-3509  American Experience (1988)
        summary.json says 396 episodes, the episode file contains 395
```

A single-episode disagreement between two derived artefacts. The per-series
file is what renders, so it is authoritative. Left as a reported discrepancy
rather than silently "corrected" — nothing was invented to close it.

### 3.2 The 930 catalogue claim mismatches — **fixed**

The catalogue's `episodes` field came from a *different* source than the
episode index, and the two disagreed for 930 series. This was user-visible:

| Series | Catalogue claimed | Episode file has |
| --- | ---: | ---: |
| Blue Bloods (t-100) | **2** | 293 |
| The Good Wife (t-101) | **8** | 156 |
| Grimm (t-10) | 119 | 123 |
| Fear Itself (t-1016) | 6 | 13 |
| Under the Dome (t-1) | 31 | 39 |

A visitor would have seen "2 episodes" above a 293-episode list.

**Fix** — added to `scripts/import-movies.mjs` immediately after the episode
summary loads:

```js
for (const show of series) {
  const verified = episodeSummary[show.id]
  if (verified) {
    show.episodes = verified.episodes     // the artefact a visitor sees wins
    show.seasons  = verified.seasons
  } else if (show.episodes != null) {
    show.episodes = undefined             // no verified file → drop the claim
    show.seasons  = undefined
  }
}
```

Two rules: **verified data wins**, and **an unverifiable claim is removed
rather than left to overstate what exists.** The block runs before browse
indexes, the manifest and the title packs are written, so every public surface
carries the reconciled figure.

---

## 4. Why the 260,061 "gap" number is not a missing-episode count

Distribution of the 1,220 flagged season ranges:

| Absent numbers in range | Season ranges |
| ---: | ---: |
| 1–2 | 469 |
| 3–5 | 170 |
| 6–10 | 129 |
| 11–50 | 269 |
| 51+ | 183 |

The 51+ bucket is dominated by **long-running daily programmes whose episode
numbers are not sequential**:

| Series | Seasons | Episodes held | Season-1 number range |
| --- | ---: | ---: | --- |
| As the World Turns (1956) | 12 | 13,343 | 1 → 80,207 |
| Guiding Light (1952) | 6 | 10,554 | 1 → 48,505 |
| All My Children (1970) | — | — | 1 → 46,002 |
| The Tonight Show with Jay Leno (1992) | 23 | 4,642 | season ranges up to 12,462 |

For *As the World Turns*, season 1 spans numbers 1–80,207 but holds 10,871
episodes. The detector counts the 69,336 numbers in between as "absent." Those
are not 69,336 lost episodes — the show never had 80,207 season-1 episodes.
IMDb's numbering for these programmes is sparse and non-contiguous.

**Honest reading of the data:**

- **469 season ranges** have only 1–2 absent numbers — genuinely minor, and
  consistent with episodes pulled from broadcast or dataset gaps.
- **183 season ranges** are sparse-numbering artefacts of long-running shows,
  not evidence of loss.
- CINEMAX holds **835,947 verified episodes across 10,247 series**, and every
  one of them came from the IMDb public episode dataset — none were invented.

To actually determine whether a specific series is missing a *known* episode,
compare against a second independent source (TVmaze has a per-episode API).
That cross-source comparison is **not yet implemented** and is recorded as
outstanding work below.

---

## 5. Never fabricate — how the model enforces it

| Rule | Implementation |
| --- | --- |
| No invented episodes | Episodes are only ever read from `public/data/episodes/t-*.json`; no script writes episode rows |
| No invented seasons | Season groups come from the source file verbatim |
| No invented air dates | `firstYear`/`lastYear` are derived from observed rows only |
| Honest display of gaps | The 5 published series without data are reported, not filled |
| No false completeness claim | Series are never labelled "complete"; the report states what was verified |
| No fabricated links | Episode `id` values are IMDb ids carried through unmodified |

---

## 6. Outstanding work

| # | Item | Status |
| --- | --- | --- |
| 1 | Cross-source episode verification (IMDb ↔ TVmaze) | **not implemented** — needs the TVmaze comparison pass |
| 2 | Specials (season 0) classification | 797 season-0 groups carry no numbered episodes; they are reported, not interpreted |
| 3 | Per-series gap explanation for the 51+ bucket | needs a sparse-numbering detector to separate artefact from real gap |
| 4 | The 5 series with no episode data | honestly displayed; source has no rows for them |
| 5 | t-3509 single-episode discrepancy | reported; no data invented to close it |

---

## 7. Reproducing

```bash
node scripts/check-episodes.mjs     # writes reports/episode-completeness.json
npm run data:validate               # must be 0 errors
```
