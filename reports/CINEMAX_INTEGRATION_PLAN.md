# CINEMAX Integration Plan

Generated: 2026-12-04
Principle: preserve the React/Vite architecture, keep GitHub Pages as the host, never delete existing valid data, never ingest unlicensed data, never invent missing information.

---

## 0. Constraints carried forward

- **No Next.js.** The only Cloudflare Next.js capability available is a build/deploy skill with no data access (see `NEXTJS_CLOUDFLARE_CAPABILITY_REPORT.md`). Using it would mean deploying Cloudflare infrastructure, which is forbidden.
- **No migration.** GitHub Pages stays the deployment target. `deploy.yml` is unchanged.
- **No unlicensed ingestion.** Anything without a verified licence is out.
- **Incremental only.** Every import must be re-runnable and additive.

---

## Phase 1 — Filming locations (CC0, ready now)

**Source:** `Flightmussy/filmmap-dataset` → `productions.csv` (37,259 rows, CC0).

**Steps:**
1. Add `filmmap-dataset` to `scripts/fetch-datasets.mjs` with a `minBytes` guard and a pinned snapshot URL (not `main`, so imports are reproducible).
2. Add a `scripts/import-filmmap.mjs` that:
   - Parses the CSV incrementally (streaming, not whole-file in memory).
   - Joins on `qid` → resolves to a CINEMAX title via the Wikidata/IMDb ID already stored per record.
   - **Skips** any title not already in CINEMAX — never creates titles from this source.
   - Writes `public/data/enrichment/locations.json` as a *new* pack; existing `public/data/titles/` untouched.
   - Records provenance per record: `{ source: 'filmmap-dataset', license: 'CC0-1.0', snapshot: '2026-11-08', qid, retrievedAt }`.
3. Only `kind` values `film` and `tv` are imported. `game`/`manga` are excluded (out of catalogue scope); `anime` is imported but must respect the existing moderation boundary (SAFE only).

**Deduplication:** key on CINEMAX title ID. One location record per title, merged, never appended twice.

**Test:** `npm run data:validate` gains a check that every location record's `titleId` resolves to an existing title and every record carries licence + provenance.

---

## Phase 2 — Person portraits and biographies (highest user value)

**Gap:** 0 licensed actor portraits today. This is the mission's stated high-priority item.

**Sources:**
- **Wikimedia Commons API** — portraits. Free licence, but **crediting the author and naming the licence is usually mandatory**.
- **Wikidata API** (CC0) — `P569` birth date, `P19` birth place, `P106` occupation, `P345` IMDb ID, `P27` country.

**Steps:**
1. `scripts/fetch-wikidata.mjs` — resolve each CINEMAX person's Wikidata QID via their IMDb ID (`P345` reverse lookup), then pull biography fields. Cache the QID per person so it is fetched once, ever.
2. `scripts/fetch-commons-portraits.mjs` — for each person with a Commons image:
   - Fetch the image plus its `imageinfo` `extmetadata`: `Artist`, `LicenseShortName`, `LicenseUrl`, `Credit`.
   - **Reject** any image whose licence is not on an allow-list (CC0, CC BY, CC BY-SA, PD). Reject non-free/fair-use templates outright.
   - Download at a bounded thumbnail width (e.g. 600px) to keep `public/data/people/` small.
   - Store `portrait: { url, author, license, licenseUrl, sourcePage }` per person.
3. **Fallback:** when no eligible portrait exists, the person page must render the existing placeholder — never a broken image, never an unlicensed stand-in.

**Attribution:** the person page renders author + licence alongside the image where the licence requires it.

**Scale caution:** CINEMAX has 20,000 people. Fetch in batches with rate-limit handling and checkpointing; only the subset with a resolvable Commons image will yield a portrait. Report the real number found — do not claim coverage that was not measured.

---

## Phase 3 — Episode stills

**Source:** TVmaze API (free, rate-limited, requires attribution).
CINEMAX already consumes a TVmaze HuggingFace *snapshot*; switching to the live API adds images the snapshot lacks.

- Fetch per show, cache by TVmaze show ID, honour the published rate limit with backoff.
- Store `still: { url, credit }` per episode; absent stills stay absent.
- Episode count is 1,013,466 — fetch only for series actually rendered in the UI first (incremental, demand-driven), never all at once.

---

## Phase 4 — Subtitles

Currently 15 verified tracks (Sintel only). CINEMAX's own rule is that unverified subtitles are never claimed.

- **OpenSubtitles API** requires an API key and acceptance of its terms → **blocked on user credentials**. Nothing to do until a key is provided.
- Until then: keep the current behaviour (missing subtitles stated honestly). Do not scrape.

---

## Phase 5 — Public-domain rights rigour

**Do not ingest RightsAtlas data** (no licence). Adopt its *method*:

1. Extend `config/public-domain-films.json` records with a `rights` object:
   ```json
   { "layers": { "print": { "status": "verified_pd|likely_restored|unknown",
                            "evidence": [ { "type", "note", "source", "url" } ] } },
     "lastVerified": "YYYY-MM-DD" }
   ```
2. Enforce in `scripts/validate-data.mjs`: **a `verified_pd` status with an empty `evidence` array is an error** — mirrors RightsAtlas's build-fails-without-a-citation rule.
3. Add a URAA gate: non-US works first published 1930 or later default to `likely_restored` unless an explicit analysis is attached.
4. Compute the PD cutoff from the clock at build time so it never goes stale.

---

## Phase 6 — Ongoing discovery

- Keep `awesomedata/awesome-public-datasets` (MIT) as a quarterly discovery pass; it was updated the same day this audit ran.
- Re-verify licences at every import. A licence that changes to "no licence" stops the import.

---

## What this plan deliberately does NOT do

| Not done | Reason |
| --- | --- |
| Introduce Next.js | Forbidden; capability adds nothing for data access |
| Create Cloudflare Pages/Workers/D1/R2/KV | Forbidden — no migration |
| Ingest RightsAtlas dossiers | No licence |
| Ingest unlicensed public-domain bundles | Conflicts with CINEMAX's own per-item standard |
| Scrape IMDb pages or copy IMDb images | Prohibited by CINEMAX's own rules |
| Claim actor portrait coverage before measuring it | Never invent missing information |
| Delete or overwrite existing data | All imports additive |
| Modify any external repository | Read-only access only |

---

## Suggested sequencing

| Order | Phase | Blocked on | Effort |
| --- | --- | --- | --- |
| 1 | Phase 1 — filmmap locations (CC0) | nothing | low |
| 2 | Phase 5 — rights rigour (method only) | nothing | low |
| 3 | Phase 2 — portraits/biographies | nothing (rate limits) | high |
| 4 | Phase 3 — episode stills | nothing (rate limits) | medium |
| 5 | Phase 4 — subtitles | OpenSubtitles API key | medium |

Phases 1, 2, 3 and 5 require no external approval and can begin immediately.

---

## Phase 1 — EXECUTED (2026-12-05)

| | Before | After |
| --- | ---: | ---: |
| CINEMAX titles | 40,015 | **40,015** |
| People | 20,000 | 20,000 |
| Playable titles | 26 | 26 |
| Subtitle tracks | 15 | 15 |
| Anime SAFE / REVIEW / REJECTED | 1,838 / 616 / 546 | 1,838 / 616 / 546 |
| **Titles with enrichment** | 0 | **16,878** |
| **Staged (held, unpublished)** | 0 | **17,410** |

Delivered:

- `scripts/fetch-wikidata-ids.mjs` — resumable QID→IMDb bridge (34,715 resolved, 0 failed)
- `scripts/import-filmmap.mjs` — additive import, dedup, per-record provenance
- `scripts/lib/moderation.mjs` — **shared content-policy module (v2.1)**
- `scripts/test-content-policy.mjs` — 41/42 policy proofs (`npm run test:policy`)
- `scripts/portraits/fetch-commons-portraits.mjs` — portrait pipeline (dry-run)
- `scripts/subtitles/opensubtitles.mjs` — subtitle adapter (gate closed)
- `public/data/enrichment/{locations,new-titles}.json`
- 8 reports (4 updated, 4 created)

---

## DECISION REQUIRED — applying policy v2.1 to the existing catalogue

`npm run test:policy` has exactly one failing check, and it represents a real
choice that has **not** been made:

```
FAIL  moderation summary policy version matches — 2.0
```

`moderation/summary.json` still says **v2.0**. Re-screening the same 3,000
anime under the new **v2.1** policy yields:

| | SAFE | REVIEW | REJECTED | Published total |
| --- | ---: | ---: | ---: | ---: |
| Current (v2.0) | 1,838 | 616 | 546 | 40,015 |
| Re-screened (v2.1) | 1,836 | 620 | 544 | **40,013** |
| Delta | −2 | +4 | −2 | **−2** |

The two records that would move SAFE → REVIEW:

| ID | Title | Why held |
| --- | --- | --- |
| `a-113311` | Kakushigoto | synopsis contains "erotic manga" (a character's profession) |
| `a-21078` | Aoharu x Machinegun | synopsis contains "erotic manga" (a character's profession) |

Neither is erotic manga — both are mainstream comedies that **mention** it in
the plot. Under *ambiguous = REVIEW*, they are held rather than banned.

### What applying it would require

1. Re-run `import-anime.mjs` through the shared v2.1 module → 1,836 approved
2. Rebuild catalogue packs (removes 2 titles) → **40,015 → 40,013**
3. Rebuild search index + manifest + sitemaps
4. Update the exact-count assertions in `validate-data.mjs` and
   `test-content-policy.mjs` (currently 1,838 / 616 / 546 and 40,015)
5. Full re-verification

### Why it is not done yet

It changes **published counts** on the live site and directly conflicts with
the standing instruction to preserve 40,015 titles and the exact anime counts.
The new policy authorises reclassification (*"do not assume previously SAFE
records satisfy this stricter policy"*) and explicitly prefers a smaller
catalogue — but shrinking the public catalogue is a visible, user-facing change
that warrants approval.

**Recommendation:** approve the reclassification. It is the conservative
direction (2 fewer published, 2 more held), and leaving a stale policy version
on record is worse than a correct, smaller catalogue.

---

## Next actions (no approval needed)

| # | Action | Status |
| --- | --- | --- |
| 1 | Commit Phase 1 reports + scripts | **awaiting your approval** |
| 2 | Diagnose live `browse?watchable=1` returning 0 links | open |
| 3 | Fix deep-link 404s on GitHub Pages | open (host limitation) |
| 4 | Apply v2.1 reclassification (40,015 → 40,013) | **needs decision** |
| 5 | Portrait dry-run at scale | open |
| 6 | Subtitles for 25 playable titles | blocked on API key + licence policy |
