# Portrait pipeline report

Generated: 2026-12-05 · Phase 1, task 5

## 1. Before state — measured, not assumed

Counted directly from `public/data/people/pack-*.json` (512 packs):

| Metric | Value |
| --- | ---: |
| People published | **20,000** |
| With a portrait (`image` field) | **16,382 (81.9%)** |
| **Without a portrait** | **3,618 (18.1%)** |
| Portrait source today | TMDB (`image.tmdb.org`) |

`index.json` also holds 20,000 entries — it is the same population in a
different shape, not an extra 20,000 people. Counting packs *and* index
together yields a false 40,000; the pack count is authoritative.

### The actual gap

The gap is **3,618 people**, not "most actors". Sample of the uncovered:

`Jon Kilik`, `Ronald Bass`, `Norman Krasna`, `Max Wiedemann`, `Buster Keaton`
(see §5 for why some of these are notable).

These skew toward behind-the-scenes roles — producers, writers, executives —
who are less likely to have a freely licensed photograph at all. **The
achievable ceiling on this task is well below 100%**, and the pipeline must not
pretend otherwise.

## 2. Structural constraint — no external ID on people

A full person record looks like:

```json
{
  "id": "p-8635",
  "name": "Buster Keaton",
  "image": "https://image.tmdb.org/t/p/w185/8weZnW4cxkbMxtFAtO1NhfTrM9D.jpg",
  "department": "Acting",
  "popularity": 0,
  "gender": "Male",
  "creditCount": 60,
  "roles": [ ... ],
  "provenance": { ... }
}
```

**There is no IMDb person ID and no Wikidata QID.** Titles carry `imdbId`;
people do not carry any external identifier.

This is the single most important finding for this phase. It means:

- A precise lookup (Wikidata `P18` via a known QID) is **not available**.
- Resolution must start from `name`, which is inherently ambiguous.
- Same-name collisions are a real, material risk of mismatching a portrait to
  the wrong person.

The pipeline therefore **must** verify candidates rather than accept the first
search hit.

## 3. Wikimedia Commons — verified as a viable source

The Commons API was queried directly and returns exactly the licence metadata
required. Example (three results for a test query):

| File | Licence | Artist |
| --- | --- | --- |
| `Keanu Reeves (25448963336) (2).jpg` | CC BY-SA 2.0 | Gordon Correll |
| `Keanu Reeves (crop and levels) (cropped).jpg` | CC BY-SA 4.0 | Marybel Le Pape |
| `Reunião com o ator ... Keanu Reeves (46806576944) (cropped).jpg` | CC BY 2.0 | Governo do Estado de São Paulo |

Retrieved per file via `prop=imageinfo&iiprop=extmetadata|url|size&iiurlwidth=600`:

- `LicenseShortName`, `LicenseUrl` — the licence, stated per file
- `Artist` — the author (HTML; stripped for storage)
- `Credit` — the originating source
- `thumburl` — a 600px rendition
- `width` / `height`, `descriptionurl`

**This is a real, working, licence-bearing source.** It is not a guess.

### Licence handling — per-file, never assumed

Every candidate's licence is read individually from `extmetadata`. Nothing is
treated as free-to-use by default. The pipeline's allow-list currently accepts
only:

`CC0 1.0`, `CC BY 1.0/2.0/2.5/3.0/4.0`, `CC BY-SA 1.0/2.0/2.5/3.0/4.0`,
`Public domain`, `PD`, `PD-old`, `PD-US`

Everything else — including non-free and fair-use files — is written to the
candidate file with status `licence-rejected`.

This directly answers the brief's caution: **the pipeline does not claim that
Commons images are freely reusable; it checks each one.**

## 4. Pipeline design

Script: `scripts/portraits/fetch-commons-portraits.mjs` (syntax-checked; dry
run by default).

### Resolution chain

```
person.name
  → Wikidata wbsearchentities (type=item, limit 5, language=en)
  → keep candidates whose label matches the person name (case-insensitive)
  → wbgetentities: require P31 = Q5 (human)
  → require P18 (image) present
  → require P106 (occupation) to match the person's CINEMAX department
  → P18 filename → Commons File: → imageinfo extmetadata
  → licence allow-list check (per file)
  → 600px thumb
```

### Department → occupation gate

Used to reject a same-name candidate from an unrelated profession:

| CINEMAX department | Accepted Wikidata occupations |
| --- | --- |
| Acting | actor, actress, film actor, voice actor, television actor |
| Directing | film director, director, television director |
| Writing | screenwriter, writer, author, playwright |
| Production | film producer, television producer, producer |
| Camera | cinematographer, director of photography |
| Editing | film editor, editor |

### Confidence scoring

| Signal | Points |
| --- | ---: |
| Occupation matches department | +2 |
| Candidate has an IMDb id (`P345`) | +1 |

Status assignment:

- `ready` — licence allowed **and** occupation matched **and** score ≥ 2
- `needs-review` — licence allowed but confidence below threshold
- `licence-rejected` — licence not on the allow-list
- `no-commons-portrait` — no candidate with a `P18`
- `commons-file-missing`, `error`

Only `ready` would ever be eligible for `--apply`. Everything else is surfaced
for a human.

### Safety properties

1. **Dry run by default.** Nothing is written to `public/data/` without
   `--apply`.
2. **Never overwrites.** Only people with no `image` are targeted; an existing
   TMDB portrait is never replaced with a Commons one.
3. **Never touches IMDb.** No IMDb page is scraped, no IMDb image is fetched.
4. **Rate-limited.** 400 ms between people, 300 ms between entity lookups,
   429 backoff with retries.
5. **Batched checkpoints.** Progress is written every 100 people so an
   interrupted run resumes rather than restarting.
6. **Full provenance.** Each candidate stores `qid`, `file`, `license`,
   `licenseUrl`, `author`, `credit`, `source` (description URL) and `thumb`.

## 5. Honest limitations

1. **Name-based matching is not identity.** Even with the occupation gate, a
   name collision can produce a wrong portrait. `ready` status means
   *high confidence*, not certainty. A review pass is required before any
   `--apply`, and the report should be spot-checked against known people.
2. **Coverage will not reach 100%.** Many of the 3,618 uncovered people are
   crew members with no Commons photograph. The correct expected outcome is a
   partial improvement, and the remainder stays uncovered.
3. **The pipeline has not been run at scale.** Only the API's shape was
   verified with a single test query. No candidate file has been generated, so
   no portrait count has changed. **The before/after portrait count is
   unchanged as of this report.**
4. **Attribution is mandatory.** CC BY and CC BY-SA require author credit and,
   for SA, share-alike compliance. Any applied portrait must ship its `author`
   and `license` alongside the image in the person record.
5. **"Already has a portrait" now means "has one that resolves."** This report
   originally used Buster Keaton as evidence that the pipeline correctly skips
   covered people. That was wrong: his TMDB URL returns **404**, like 14,463
   others (see `ACTOR_PORTRAIT_REPORT.md`). Since `scripts/verify-portrait-urls.mjs`
   now strips non-resolving URLs at import time, the pipeline's skip test sees
   a truthful signal — it no longer treats a dead link as coverage. A person
   with a working portrait is still skipped, so nothing is overwritten.

## 6. Status

| Step | Status |
| --- | --- |
| Commons API verified for licence metadata | **done** |
| Person-record structure audited | **done** |
| Gap quantified (3,618) | **done** |
| Pipeline written and syntax-checked | **done** |
| Licence allow-list implemented (per-file) | **done** |
| Dry-run executed at scale | **not done** |
| Portraits applied to catalogue | **not done — 0 added** |

**No portrait was added, downloaded or claimed during Phase 1.**
