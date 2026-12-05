# Useful GitHub Datasets

Generated: 2026-12-04
Every licence below was verified by downloading and reading the repository's `LICENSE` file, not by trusting the API metadata field.

---

## Tier 1 — Adopt

### 1. `Flightmussy/filmmap-dataset` — Filming Locations of the World

| Field | Value |
| --- | --- |
| URL | https://github.com/Flightmussy/filmmap-dataset |
| Purpose | Where films and series were actually shot, joined to productions |
| Licence | **CC0 1.0 Universal** — read from `LICENSE`; factual records dedicated to the public domain |
| DOI | 10.5281/zenodo.22000629 |
| Data format | `productions.csv`, `filming-locations.csv` (UTF-8 CSV), `filming-locations.geojson` |
| Records (verified) | **37,259 productions** (37,260 CSV lines incl. header); 37,350 places |
| Composition | 30,703 films, 3,614 series, 2,164 video games, 398 anime, 380 manga |
| Snapshot | 8 November 2026 |
| Update frequency | Rebuilt on every site deploy; repo snapshot per release |
| Access limits | None — raw files, no key |
| CINEMAX potential | **High** |

Key fields in `productions.csv`:

```
qid, name, kind, year, end_year, years, relation, series, sitelinks,
located_places, countries_only, description, wikipedia, wikidata, url, ...
```

**Why it matters:** `qid` is a **Wikidata item ID** and `wikidata`/`wikipedia` are direct links. CINEMAX already keys titles by IMDb ID; Wikidata records IMDb IDs, so `qid` gives CINEMAX a cross-provider join path for ID matching and deduplication — one of the mission's stated requirements. The `kind` column separates film/tv/game/anime, so it can feed the existing anime moderation boundary. `verified_place_slugs` / `verified_source_urls` provide provenance.

Supplementary: `filming-locations.csv` carries `image`, `image_page`, `image_by`, `image_licence`, `image_licence_url` — Wikimedia Commons photographs **with photographer credit and licence already resolved**, which is exactly what CINEMAX needs to publish images lawfully.

---

### 2. `awesomedata/awesome-public-datasets` — curated discovery index

| Field | Value |
| --- | --- |
| URL | https://github.com/awesomedata/awesome-public-datasets |
| Purpose | Topic-centric index of high-quality open datasets |
| Licence | **MIT** |
| Data format | reStructuredText README + `apd-core` YAML metadata |
| Records | Full catalogue; **Entertainment** section holds 20+ entries |
| Update frequency | Active — last push 2026-12-04 (same day) |
| Access limits | None |
| CINEMAX potential | Medium — as a *discovery index*, not a data source |

Relevant entries already surfaced from its Entertainment section: Anime Filler Episodes (HuggingFace), My Kids TV age-graded film catalog, RightsAtlas public-domain films, and from GIS: Filming Locations of the World and the Geospatial Wikidata Dataset.

---

## Tier 2 — Study the methodology, do not ingest

### 3. `BitGitty/rightsatlas` — RightsAtlas

| Field | Value |
| --- | --- |
| URL | https://github.com/BitGitty/rightsatlas |
| Purpose | Evidence-backed public-domain research: "is it public domain?" |
| Licence | **NONE — no license file found** ⇒ all rights reserved by default |
| Data format | `data/films/*.json` (one dossier per film), `engine.py`, `build.py` |
| Records (verified) | **162 film dossiers** in `data/films/` (+ `pending/`, `collections.json`, `corrections.jsonl`, `link_status.json`) |
| Update frequency | Active — last push 2026-12-04 |
| Access limits | Public read; **no grant of reuse rights** |
| CINEMAX potential | High as a *pattern*, zero as *data* |

Verified dossier schema:

```json
{
  "id": "all-quiet-on-the-western-front-1930",
  "title": "All Quiet on the Western Front",
  "year": 1930, "country": "US",
  "last_verified": "2026-09-01",
  "layers": {
    "print":  { "status": "verified_pd", "evidence": [ { "type": "term_expiry",
                 "note": "...", "source": "US Copyright Office — Duration of Copyright",
                 "url": "https://www.copyright.gov/help/faq/faq-duration.html" } ] },
    "score":  { "status": "verified_pd", "evidence": [ ... ] },
    "...": "story / trademark / restoration layers"
  },
  "watch": { }, "editorial": { }, "faq": { }, "byline": { }
}
```

Its rules are directly worth copying into CINEMAX's own validation:
- No `verified_pd` claim without a citation — **build fails** otherwise.
- Foreign works from 1930+ default to `likely_restored` unless a documented **URAA** analysis is attached.
- PD cutoff is computed from the clock, so it never goes stale.
- Nightly archive.org health check (`scripts/linkcheck.py`).

---

## Tier 3 — Rejected

| Repository | Licence | Why rejected |
| --- | --- | --- |
| `select/movies-deluxe` | NONE | 3.5 GB bundle of Archive.org/YouTube links, no licence, no per-item rights evidence |
| `samuelpetroline/stremio-archive.org-addon` | NONE | Code only, no dataset |
| `yelabb/cinedantan` | NOASSERTION | Streaming site, stale (last push 2023) |
| CelebA / `face_classification` / `iran-celeb` / CN-Celeb | varies | Face images for model training — not licensed actor portraits for publication |
| OpenSubtitles2018 corpora, Farsi/Russian/Ukrainian subtitle datasets | varies | NLP research corpora; no per-title publication rights |
| IMDB review / MM-IMDb sentiment corpora | varies | Derived from IMDb content, no redistribution grant |

---

## 4. Not on GitHub — the actual gaps

Discovery showed that CINEMAX's remaining gaps are **not** filled by GitHub repositories. They are filled by APIs:

| CINEMAX gap | Best source | Why not GitHub |
| --- | --- | --- |
| Actor portraits with faces | **Wikimedia Commons API** (free licence, attribution required) | No licensed portrait dataset on GitHub |
| Person biographies, birth dates | **Wikidata API** (CC0) | Only dumps on Wikimedia, not GitHub |
| Episode stills / images | **TVmaze API** (free, rate-limited) | Only a HuggingFace parquet snapshot is used today |
| Public-domain media discovery | **Internet Archive advancedsearch API** | Already used for metadata, not for discovery |
| Subtitles beyond the 15 Sintel tracks | **OpenSubtitles API** (key + terms required) | No lawful dataset on GitHub |

See `CINEMAX_INTEGRATION_PLAN.md` for how these slot into the existing React/Vite pipeline without touching the frontend.
