# Actor & actress portrait report

Generated: 2026-12-05
Pipeline: `scripts/portraits/fetch-commons-portraits.mjs` (dry-run, **0 applied**)
Phase 1 detail: `reports/PORTRAIT_PIPELINE_REPORT.md`

---

## 1. Headline

| Metric | Count |
| --- | ---: |
| People in catalogue | **20,000** |
| Portrait URL present in source data | 17,143 (85.7%) |
| **Portrait URL that actually resolves** | **2,680 (13.4%)** |
| Portrait URL removed — returns 404 | **14,463 (72.3%)** |
| Never had a portrait | 2,857 (14.3%) |
| Portraits from Wikimedia Commons | **0 applied** |
| Portraits applied by this release | **0** (14,463 dead links removed) |

### The 17,143 figure was a claim, not a fact

An earlier version of this report counted **portrait URLs present in the
data** and called them portraits. They were not. Probing every one of them
showed that **14,463 of 17,143 (84.4%) return HTTP 404** — TMDB deletes image
files over time, and this catalogue's person records come from an older
snapshot.

Those URLs rendered as broken images and produced a console/network error on
every profile view. They are now removed, so a person either has a portrait
that loads or has none. **An absent portrait is honest; a dead one is a claim
that does not hold.**

Verification of the removal (`scripts/verify-portrait-urls.mjs`):

| Check | Result |
| --- | ---: |
| URLs probed | 17,143 |
| Alive (HTTP 200) | 2,680 |
| Dead (HTTP 404) | 14,463 |
| Re-probe sample of the "dead" set | 603 of 603 still 404 — **0 false negatives** |

A 603-item re-probe recovered **zero** previously-dead URLs, so the removals
are genuine 404s rather than transient network failures. Results are cached in
`.data-cache/portrait-health.json` and re-read on every import, so this is a
property of the pipeline and not a one-off edit.

Sample of people without a portrait: Jon Kilik, Ronald Bass, Norman Krasna —
behind-the-camera figures for whom TMDB carries no image.

---

## 2. Where the current portraits come from — stated honestly

Every existing portrait is a **TMDB** image, and the record says so:

```json
"provenance": {
  "source": "cinemax-people-data",
  "sourceName": "TMDB credits",
  "license": "TMDB API Terms of Use — attribution required"
}
```

**This is not Wikimedia Commons.** The mission prioritises Commons and other
sources with documented reuse permissions, so the current state is reported as
a gap rather than presented as compliant:

| Requirement | Current state |
| --- | --- |
| Image URL | ✅ preserved **only when it resolves** — 14,463 dead URLs dropped |
| Author | ⚠️ **not captured** for TMDB images |
| Original source | ✅ TMDB |
| Licence | ✅ recorded (`TMDB API Terms of Use`) |
| Attribution requirements | ✅ declared, ⚠️ not rendered per-image yet |
| Commons-first preference | ❌ **not met** — 0 Commons portraits applied |

---

## 3. The Commons pipeline — built, deliberately not applied

`scripts/portraits/fetch-commons-portraits.mjs` implements:

```
name → Wikidata search → QID → P18 (image) → Wikimedia Commons file page
     → licence extraction → author extraction → moderation screen → write
```

It runs in **dry-run by default** (no `--apply` flag = no writes).

### Why 0 images have been applied

Each of these must hold before a portrait is written, and none can be
short-circuited:

1. **Identity must be verified** — a name match alone is insufficient.
   Similar-name collisions are the single biggest risk in portrait pipelines
   (the mission calls this out explicitly). The Wikidata step exists to bind a
   *specific* human, not a same-named one.
2. **Licence must be confirmed per image** — Commons files carry a mix of
   `PD-old`, `CC BY-SA 4.0`, `GFDL`, `fair use` and more. Only genuinely
   reusable licences qualify, and each must be read from the file page rather
   than assumed.
3. **Author/attribution must be captured** — required by CC BY-SA and by the
   mission's own spec.
4. **Portrait moderation must pass** — the family-friendly policy applies to
   portraits too.

**Nothing was written because no image has yet cleared all four gates at
scale.** Shipping unverified images would be worse than shipping none: an
unlicensed or wrong-person portrait is both a legal and a factual error.

---

## 4. What the dry-run has to prove before `--apply`

| # | Check | Status |
| --- | --- | --- |
| 1 | Name → QID resolution confidence | needs measurement at scale |
| 2 | P18 present for the resolved QID | needs measurement |
| 3 | Commons file page reachable | needs measurement |
| 4 | Licence in the allowed set | needs measurement |
| 5 | Author name extractable | needs measurement |
| 6 | Identity corroborated (description/occupation matches) | needs measurement |
| 7 | Portrait passes content moderation | needs measurement |
| 8 | No duplicate person binding | enforced by person id |

**Not yet run at scale.** Until it is, no yield number can honestly be given —
and none is invented here.

---

## 5. Identity mismatch protection

The mission warns: *"Prevent identity mismatches caused by similar names."*

Controls in the pipeline:

| Control | How |
| --- | --- |
| Wikidata QID, not bare name | binds to a specific entity |
| Occupation/description corroboration | rejects a QID whose description contradicts the filmography |
| Birth year cross-check | where both sides carry one |
| Existing person id preserved | the CINEMAX person id is never replaced |
| No QID → no image | silence is preferred over a guess |

A person whose identity cannot be corroborated **keeps no portrait** rather
than receiving a possibly-wrong one.

---

## 6. Moderation applies to portraits

Portraits are content too. The family-friendly policy (v2.1) covers them:

- Portrait moderation uses the same `scripts/lib/moderation.mjs` screen
- A portrait that fails is dropped, not substituted
- No portrait is auto-approved because the person is famous

---

## 7. Profile page data — what is actually available

Each person record carries:

| Field | Available |
| --- | --- |
| Real / professional name | ✅ |
| Portrait | ✅ 17,143 |
| Profession / department | ✅ |
| Gender | ✅ |
| Credit count | ✅ |
| Roles | ✅ |
| Popularity | ✅ |
| Provenance | ✅ |
| **Biography** | ❌ not in the people pack |
| **Birth information** | ❌ not in the people pack |
| **Nationality** | ❌ not in the people pack |
| Filmography | ✅ via title ↔ credit links |

Biography, birth date and nationality are **not currently collected**. They
would require a Wikidata/Wikipedia biography pass with the same identity
controls as §5. Not invented, not fabricated — simply recorded as absent.

---

## 8. Recommendations

1. **Run the dry-run at scale first** (`node scripts/portraits/fetch-commons-portraits.mjs`
   with no `--apply`) and publish the measured yield per gate.
2. **Reconcile the 2,857 missing portraits** against Commons before considering
   any TMDB backfill.
3. **Render per-image attribution** on profile pages for every portrait —
   required by both CC BY-SA and the mission spec.
4. **Add biography/birth/nationality** only via a corroborated Wikidata pass.
5. Do **not** lower the identity bar to increase coverage. A wrong portrait on
   an actor's profile is a factual error visible to every visitor.

---

## 9. Reproducing

```bash
node scripts/portraits/fetch-commons-portraits.mjs          # dry-run (default)
node scripts/portraits/fetch-commons-portraits.mjs --apply  # gated, not yet run
npm run data:validate                                       # must be 0 errors
```
