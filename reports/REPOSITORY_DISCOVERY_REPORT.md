# Repository Discovery Report

Generated: 2026-12-04
Scope: GitHub repositories accessible to the authenticated account, plus public repositories relevant to CINEMAX.
Constraint honoured: CINEMAX remains on GitHub Pages. No migration, no Next.js rebuild.

---

## 1. Authenticated access

| Item | Value |
| --- | --- |
| Tool | GitHub CLI (`gh`) |
| Account | `redonemakhlouf64-cyber` |
| Token scopes | `gist`, `read:org`, `repo`, `workflow` |
| Protocol | HTTPS |
| Private repo access | Yes (own private repos readable) |

The token is stored in `~/.config/gh/hosts.yml` and was never printed, exported, or written to any file in this repository.

### Configured git remotes

Only one remote is configured in the working tree:

| Remote | URL | Role |
| --- | --- | --- |
| `origin` | `https://github.com/redonemakhlouf64-cyber/cinemax-movies.git` | CINEMAX source of truth |

### Repositories owned by this account (13)

| Repository | Visibility | Relevant to CINEMAX |
| --- | --- | --- |
| `cinemax-movies` | public | **Yes — this project** |
| `asp-bot` | public | No |
| `social-auto-publisher-core` | public | No |
| `aliexpress-affiliate-platform` | private | No |
| `aliexpress-admin-dashboard` | private | No |
| `landing-page` | public | No |
| `blogger-automation` | public | No |
| `blogger-deploy` | private | No |
| `RPSGame` | public | No |
| `ZT9101_vendor_linux_driver` | public (fork) | No |
| `Automatisme-` | public | No |
| `Automatisme` | public | No |
| `QubeVM` | public (fork) | No |

**Result: no second CINEMAX data repository exists.** All CINEMAX data currently lives in `cinemax-movies` (`public/data/`, `config/`). There is no multi-repository split to synchronise today.

---

## 2. Search method

Public repositories were discovered with `gh search repos` across targeted queries: public domain film/movie datasets, film/TV episode datasets, subtitle datasets, actor/portrait datasets, poster/artwork datasets, TVmaze, Wikidata/Wikimedia Commons, Internet Archive, OpenSubtitles, IMDB datasets, and curated dataset lists.

Candidate repositories were then verified individually through the GitHub API for: SPDX license, star count, last push date, repository size, archived status, and top-level file listing. Where a repository claimed a licence, the `LICENSE` file itself was downloaded and read rather than trusting the metadata field.

---

## 3. Verified candidates

Full evaluation, licences and record counts are in `USEFUL_GITHUB_DATASETS.md` and `LICENSE_AND_PERMISSION_AUDIT.md`. Summary of the repositories that survived verification:

| Repository | Licence (verified) | Records | Verdict |
| --- | --- | --- | --- |
| `Flightmussy/filmmap-dataset` | **CC0 1.0** (LICENSE file read) | 37,259 productions | Adopt — highest value |
| `awesomedata/awesome-public-datasets` | **MIT** | curated index | Adopt as discovery index |
| `BitGitty/rightsatlas` | **NONE** | 162 film dossiers | Learn from methodology; data not reusable |
| `select/movies-deluxe` | **NONE** | 3.5 GB bundle | Reject for ingestion |
| `samuelpetroline/stremio-archive.org-addon` | **NONE** | code only | Reject — no data |
| `yelabb/cinedantan` | **NOASSERTION** | streaming site | Reject — stale (2023) |

---

## 4. Rejected categories

Large volumes of search results were deliberately rejected as not useful or not lawful to reuse:

- **Face/celebrity ML datasets** (CelebA, `face_classification`, `iran-celeb`, CN-Celeb): face images for model training, not licensed actor portraits for publication. Rejected on licence and purpose.
- **Subtitle NLP corpora** (OpenSubtitles2018 sentence corpora, Farsi/Russian/Ukrainian subtitle datasets): linguistic research corpora, no per-title publication rights. Rejected.
- **Sentiment/ML movie datasets** (IMDB review corpora, MM-IMDb): derived from IMDb content, no redistribution grant. Rejected.
- **Unlicensed "public domain movie" bundles**: a collection label is not per-item proof of permission, which is CINEMAX's own stated standard. Rejected.

---

## 5. Outcome

- 1 repository fully verified and adoption-ready (`filmmap-dataset`, CC0).
- 1 curated index verified (MIT) for ongoing discovery.
- 1 methodologically excellent but unlicensed source (`rightsatlas`) — reusable as a *pattern*, not as data.
- 0 CINEMAX-specific second repositories discovered.
- 0 changes made to any external repository.
- 0 files added to the CINEMAX frontend; React/Vite architecture untouched.

## 6. Phase 1 execution update (2026-12-05)

The one adoption-ready repository was **actually adopted**, closing the gap
between discovery and integration:

| | |
| --- | --- |
| Source | `Flightmussy/filmmap-dataset` (CC0 1.0) |
| Rows ingested | 37,259 |
| Titles enriched | 16,878 |
| New productions staged | 17,410 (held, not published) |
| Catalogue change | **40,015 → 40,015 (unchanged)** |

Full detail: `CC0_IMPORT_REPORT.md`, `WIKIDATA_MATCHING_REPORT.md`.

**Not adopted, and why:**

| Source | Status | Reason |
| --- | --- | --- |
| `BitGitty/rightsatlas` | still rejected | No licence granted — methodology only |
| `awesomedata/awesome-public-datasets` | index only | MIT, but it is a directory of links, not data |
| Any IMDb-sourced repository | not used | Scraping IMDb pages/images remains prohibited |

**Discovery → integration conversion rate: 1 of 1 verified-licence source.**
The other candidates remain blocked on permission, not on effort.

No external repository was modified or deleted at any point. All work stayed
local in `~/cinemax-movies`.
