# License and Permission Audit

Generated: 2026-12-04
Scope: every external repository and dataset evaluated during repository discovery, plus CINEMAX's pre-existing sources.
Method: licence files were **downloaded and read**. The GitHub API `license.spdx_id` field was treated as a hint only, never as proof.

---

## 1. Summary table

| Source | Stated licence | Verified how | Commercial use | Attribution | Reuse decision |
| --- | --- | --- | --- | --- | --- |
| `Flightmussy/filmmap-dataset` | CC0 1.0 | `LICENSE` file read | Yes | Not required (appreciated) | **Adopt** |
| `awesomedata/awesome-public-datasets` | MIT | SPDX field (MIT text) | Yes | Retain copyright notice | **Adopt as index** |
| `BitGitty/rightsatlas` | **none** | No `LICENSE` file in root listing | **Not granted** | N/A | **Methodology only** |
| `select/movies-deluxe` | **none** | SPDX `NONE` | Not granted | N/A | **Reject** |
| `samuelpetroline/stremio-archive.org-addon` | **none** | SPDX `NONE` | Not granted | N/A | **Reject** |
| `yelabb/cinedantan` | NOASSERTION | SPDX `NOASSERTION` | Not granted | N/A | **Reject** |
| IMDb public datasets | non-commercial terms | CINEMAX already ingests | **No** — see §3 | Required | Existing, keep, disclose |
| AniList | API terms | Existing ingestion | Permitted per API terms | Required | Existing, keep |
| TMDB-derived data | TMDB terms | Existing ingestion | Permitted with attribution | **Required** | Existing, keep, attribute |
| Internet Archive items | per-item | Verified per item | Only where item permits | Required | Existing, 26 verified |
| Blender Sintel | CC BY 3.0 | Verified | Yes | **Required** | Existing, keep |

---

## 2. Detailed findings

### 2.1 `filmmap-dataset` — cleared for use

`LICENSE` text (read in full):

> CC0 1.0 Universal
>
> The dataset in this repository (filming-locations.geojson, filming-locations.csv, productions.csv — the factual records: identifiers, names, categories, countries, coordinates, dates, links, counts and ranks) is dedicated to the public domain under the Creative Commons CC0 1.0 Universal Public Domain Dedication.

- **Scope:** the three data files are explicitly dedicated. Factual records (identifiers, names, dates, coordinates) are not copyrightable in most jurisdictions anyway, and the author has waived rights on top of that.
- **Condition:** none. Attribution optional.
- **Caveat:** the repository's *code* and the site's own `atlas-compact.json` are covered by the same CC0 per the README, but `paris-permit-pins.csv` is deliberately excluded because it derives from Paris ODbL data. That file is not needed by CINEMAX.
- **Decision: safe to ingest.**

### 2.2 `rightsatlas` — no licence, so no permission

- Root listing contains `.gitattributes`, `.github`, `.gitignore`, `README.md`, `ROADMAP.md`, `assets`, `build.py`, `content`, `data`, `engine.py`, `marketing`, `packets`, `scripts`, `static`, `studio`, `tests` — **no `LICENSE`**.
- GitHub reports `license: NONE`.
- **Legal effect:** absent a licence, all rights are reserved by the author. Public readability is not a grant of reuse.
- **Decision:** CINEMAX must **not** copy the 162 dossiers, the JSON structure, or any text. What *is* reusable is the **methodology** — the idea that a public-domain claim requires a citation, that layers (print/score/story/trademark/restoration) are assessed separately, and that a URAA restoration gate applies to foreign works. Ideas and methods are not copyrightable; expression is.
- **Recommended path:** open an issue or contact the author asking for a CC0 or CC BY grant for `data/films/*.json`. Until then, do not ingest.

### 2.3 Unlicensed "public domain movie" bundles

`select/movies-deluxe` (3.5 GB), `stremio-archive.org-addon`, `cinedantan`:

- No licence file, so no permission to redistribute their compilations.
- More importantly, they conflict with **CINEMAX's own stated standard**: a public URL, an API response, or a "public-domain collection" label is not per-item proof of permission.
- **Decision: reject.** CINEMAX already verifies Internet Archive items individually; adopting a bundle would weaken that guarantee.

### 2.4 Face, subtitle and sentiment datasets

Rejected on two independent grounds:
1. **Licence** — most do not grant republication of the underlying content.
2. **Purpose** — face datasets are for model training, not for publishing identifiable people's photographs on a website; subtitle corpora are linguistic research material; IMDb review corpora derive from IMDb content.

---

## 3. Pre-existing CINEMAX obligations (unchanged)

| Source | Obligation | CINEMAX status |
| --- | --- | --- |
| IMDb public datasets | Non-commercial use; no republication of the raw files | Ingested at build time into derived JSON; raw TSVs are gitignored in `.data-cache` |
| TMDB | Attribution required (`attribution` note present in `config/content-sources.json`) | Met |
| AniList | Attribution + rate limits | Met |
| Internet Archive | Per-item rights; attribution | 26 items individually verified; others excluded |
| Blender Sintel | CC BY 3.0 attribution | `Sintel © Blender Foundation \| durian.blender.org` recorded per track |
| Wikimedia Commons (proposed) | **Credit the author and name the licence — usually mandatory** | Not yet integrated; `image_by` / `image_licence` fields already available in filmmap data |

---

## 4. Changes made

- 0 external repositories modified or deleted.
- 0 unlicensed datasets ingested.
- 0 secrets, tokens or credentials written to any file.
- CINEMAX licence disclosures left intact.

## 5. Outstanding permission requests

| Item | Action needed | Blocked on |
| --- | --- | --- |
| RightsAtlas `data/films/*.json` | Request CC0/CC BY grant from `BitGitty` | Author response |
| Wikimedia Commons portraits | Nothing — free to use with mandatory author credit | Implementation |
| OpenSubtitles | API key + acceptance of API terms | User credentials |

## 6. Phase 1 licence audit (2026-12-05)

### Newly ingested material

| Asset | Licence | Verified how | Status |
| --- | --- | --- | --- |
| `filmmap-dataset/productions.csv` | **CC0 1.0** | `LICENSE` file downloaded and read ("CC0 1.0 Universal") | **ingested** |
| Wikidata `P345` values | CC0 (Wikimedia terms) | Public API, no key required | **ingested** |
| Wikipedia-derived place slugs | CC BY-SA (Wikimedia) | Derived from `wiki_place_slugs` + `wiki_evidence_url` | **ingested, attributed** |

Every generated record embeds its own provenance block:

```json
"source": {
  "source": "Flightmussy/filmmap-dataset",
  "url": "https://github.com/Flightmussy/filmmap-dataset",
  "license": "CC0-1.0",
  "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/"
}
```

CC0 requires no attribution, but source and licence are recorded on **every**
record anyway, so provenance survives any future rehosting.

### Licence interactions worth noting

| Concern | Handling |
| --- | --- |
| Does CC0 conflict with existing TMDB data on the same title? | **No.** Enrichment is written to separate files and adds fields; TMDB-sourced fields are never overwritten. 16,238 records kept their original `countries`. |
| Does adding a Wikipedia link import CC BY-SA text? | **No.** Only the URL is stored, not article text. `description` comes from filmmap's own CC0 field. |
| Do the 17,410 staged records create a publication obligation? | **No.** They are held (0 SAFE) and are not in the public catalogue. |
| Any licence weakened by this import? | **No.** All pre-existing obligations unchanged. |

### Still not ingested, and why

| Source | Reason |
| --- | --- |
| RightsAtlas dossiers | **No licence exists.** Methodology may be studied; data may not be used. Unchanged. |
| IMDb pages, images, ratings | Scraping prohibited — no permission, and against policy. |
| OpenSubtitles subtitle files | Community-uploaded, **not automatically licensed for redistribution.** Adapter's gate defaults to REJECT. |
| Any "public domain" claim without evidence | Not accepted — evidence-gated only. |

### Portrait licensing (pipeline prepared, 0 applied)

Wikimedia Commons is the planned source. Every image licence is read
**individually** from `imageinfo.extmetadata` — `LicenseShortName`, `Artist`,
`Credit`, `LicenseUrl`. Only these are accepted:

`CC0 1.0`, `CC BY 1.0–4.0`, `CC BY-SA 1.0–4.0`, `Public domain`, `PD`,
`PD-old`, `PD-US`

Anything else — including non-free and fair-use — is written as
`licence-rejected`. **No claim is made that Commons images are freely
reusable without checking each one.** Mandatory author credit is stored per
image (`author`, `license`, `source`, `credit`).

### Secrets

- 0 API keys stored. OpenSubtitles credentials are read from environment
  variables only and were never supplied.
- Wikidata/Commons calls need no key.
- PeerTube example credentials seen earlier were never committed.
