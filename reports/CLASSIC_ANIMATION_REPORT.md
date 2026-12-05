# Classic animation report

Generated: 2026-12-05
Collection: 8 dedicated homepage rails · Browse: `/browse?genre=Animation`

---

## 1. Headline

| Metric | Count |
| --- | ---: |
| **Animation titles in catalogue** | **7,441** |
| Dedicated classic-animation rails added | **8** |
| Pre-1970 animated titles | **1,668** |
| Pre-1940 animated titles (earliest era) | **429** |
| Decades represented | **1900s → 2020s (13 decades)** |

---

## 2. The eight collections

Each rail shows the top 18 by popularity; the **pool** is the full count
available to it.

| Rail key | Title | Pool |
| --- | --- | ---: |
| `classic_cartoons` | Classic cartoons | **1,668** |
| `golden_age_animation` | Golden Age animation | **1,376** |
| `vintage_animation` | Vintage animation | **1,558** |
| `historical_animation` | Historical animation | **429** |
| `classic_animated_series` | Classic animated series | **187** |
| `family_animation` | Family animation | **2,551** |
| `modern_animation` | Modern animation | **2,943** |
| `animated_movies` | Animated movies | **5,880** |

Plus the pre-existing `cartoons` and `animation` rails.

All eight are defined in `scripts/import-movies.mjs` from a single
`animatedAll` pool, so they cannot drift apart:

```js
const animatedAll = allTitles.filter((title) => title.genres.includes('Animation'))
const classicCartoons     = rankByPopularity(animatedAll.filter(t => t.type !== 'anime' && yearOf(t) < 1970))
const goldenAgeAnimation  = rankByPopularity(animatedAll.filter(t => yearOf(t) <= 1959))
const vintageAnimation    = rankByPopularity(animatedAll.filter(t => yearOf(t) >= 1930 && yearOf(t) <= 1969))
const historicalAnimation = rankByPopularity(animatedAll.filter(t => yearOf(t) < 1940))
const classicAnimatedSeries = rankByPopularity(animatedAll.filter(t => t.type === 'series' && yearOf(t) < 1990))
const familyAnimation     = rankByPopularity(animatedAll.filter(t => t.genres.includes('Family')))
const modernAnimation     = rankByPopularity(animatedAll.filter(t => yearOf(t) >= 2010))
const animatedMovies      = rankByPopularity(animatedAll.filter(t => t.type === 'movie'))
```

Each has a matching `viewAllTo` deep link, e.g.
`/browse?genre=Animation&decade=1900`.

---

## 3. Era coverage — measured, not asserted

Animation titles by decade:

| Decade | Titles | | Decade | Titles |
| --- | ---: | --- | --- | ---: |
| 1900s | **12** | | 1980s | 539 |
| 1910s | **15** | | 1990s | 702 |
| 1920s | **83** | | 2000s | 1,324 |
| 1930s | **319** | | 2010s | 2,092 |
| 1940s | **497** | | 2020s | 851 |
| 1950s | **450** | | | |
| 1960s | **292** | | | |
| 1970s | **265** | | | |

**Every decade from 1900 onward is represented**, including the earliest
cinema period the mission asks for.

### Era boundaries are stated cuts, not art-historical claims

| Collection | Boundary | Note |
| --- | --- | --- |
| Golden Age | ≤ 1959 | a convenient cut, not a canon |
| Vintage | 1930–1969 | overlaps Golden Age by design |
| Historical | < 1940 | the earliest reachable animation |
| Classic cartoons | < 1970, non-anime | excludes anime, which has its own rail |
| Classic animated series | series, < 1990 | episodic cartoons |

The rails **overlap intentionally** — a 1955 cartoon legitimately appears in
Golden Age, Vintage and Classic Cartoons. Each rail is a lens on the same
7,441-title pool, not a partition of it.

---

## 4. Anime is separate — and deliberately so

| Genre tag | Count |
| --- | ---: |
| `Animation` | 7,441 |
| `Animation` **and** type `anime` | **0** |

Anime records carry the `Anime` genre, not `Animation`, so they never leak
into the classic-animation rails. Anime keeps its own rail and its own
moderation counts (1,836 SAFE / 620 REVIEW / 544 REJECTED).

This also means the classic-animation collections are **not** diluted by
modern TV anime — the Golden Age rails contain genuine early animation.

---

## 5. Series, seasons and episodes in the collection

The mission asks for verified episode structures on classic animated series.

| Metric | Value |
| --- | ---: |
| Classic animated series pool | **187** |
| Series with verified episode files (catalogue-wide) | **10,247 / 10,252 (99.95%)** |
| Series with no episode data — displayed honestly | 5 |
| Duplicate episodes | 0 |

Episode data for these series comes from the IMDb public episode dataset. See
`EPISODE_COMPLETENESS_REPORT.md` for the full method, including why the raw
"gap" number must not be quoted as a missing-episode count.

**No episode list was invented and no series is labelled "complete."**

---

## 6. What each collection record carries

Where available:

| Field | Available |
| --- | --- |
| Original title | ✅ |
| Release year | ✅ |
| Country / language | ✅ |
| Genres | ✅ |
| Synopsis | ✅ (≥ 40 chars, enforced) |
| Runtime | ✅ |
| Director / cast | ✅ for 35,987 / 38,130 titles catalogue-wide |
| Poster / backdrop | ✅ poster mandatory |
| IMDb id | ✅ where resolved |
| Provider provenance | ✅ every record |
| Moderation status | ✅ **all six fields, v2.1** |
| Verified episodes | ✅ for series |

---

## 7. Family-friendly screening applies here too

Every title in every classic-animation rail passed the **v2.1** content policy
before entering the catalogue. Classic does not mean exempt:

- 1,338 REVIEW and 17 REJECTED records are held out of all rails
- Anime: 620 REVIEW, 544 REJECTED withheld
- No rail, search shard or recommendation bucket can surface a held record

---

## 8. Public-domain opportunity — not yet exploited

The earliest decades (1900s–1920s: 110 titles) are the strongest candidates
for **legally accessible public-domain works** — the mission's stated
priority. CINEMAX currently has **26 playable sources**, all Internet Archive
or Blender.

**No classic animation title is yet set up for internal playback.** Extending
the playback registry to public-domain animation (e.g. early Fleischer,
Winsor McCay, silent-era shorts) is the highest-value next step for this
collection, and can be done without any rights ambiguity for items carrying a
public-domain mark.

---

## 9. Recommendations

1. **Add public-domain classic shorts to the playback registry** — the licence
   evidence pattern already exists in `config/public-domain-films.json`.
2. **Add an animation-era filter to Browse** so visitors can move beyond the
   18-item rails; the data supports it (`decade` param already wired).
3. **Collect episode structures for the 187 classic animated series** where
   missing, using the same verified-source approach.
4. **Keep era boundaries documented** in this report whenever they change.
5. **Do not merge anime into these rails** — separate moderation and separate
   genre tagging exist for a reason.

---

## 10. Reproducing

```bash
node scripts/import-movies.mjs     # prints the collection pool sizes
npm run data:validate              # 0 errors
npm run build && npm run test:site # 52/52
```
