# CINEMAX master progress

Updated: 2026-12-05
Baseline commit: `f0706e8`

---

## 1. Mission status

| # | Mission area | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Preserve existing project | ✅ done | React+Vite+GitHub Pages unchanged; no Next.js, no Cloudflare |
| 2 | Autonomous execution & auto-publish | 🔄 in progress | all local checks green; publish pending |
| 3 | Catalogue expansion to 60,000+ | ✅ **done — 87,227** | `reports/CATALOG_EXPANSION_REPORT.md` |
| 4 | Classic animation collection | ✅ done | 8 dedicated rails + `CLASSIC_ANIMATION_REPORT.md` |
| 5 | Series / seasons / episodes | ✅ done | `EPISODE_COMPLETENESS_REPORT.md`, 99.95% coverage |
| 6 | Internal video player | ✅ existing, verified | `test:site` 52/52; playback registry intact |
| 7 | Google sign-in (watch-only) | ✅ **removed permanently** | `GOOGLE_LOGIN_REMOVAL.md` |
| 8 | User accounts & personal features | 🟡 local-only | watchlist/history in `localStorage` (pre-existing) |
| 9 | Real actor profiles & portraits | ⚠️ pipeline built, 0 applied | `ACTOR_PORTRAIT_REPORT.md` |
| 10 | API & provider integration | ✅ registry audited | `API_PROVIDER_INTEGRATION_REPORT.md` |
| 11 | Subtitles & languages | ⚠️ **blocked on licence decision** | `SUBTITLE_COVERAGE_REPORT.md` |
| 12 | Family-friendly policy v2.1 | ✅ **enforced globally** | `CONTENT_MODERATION_REPORT.md`, 42/42 |
| 13 | Professional design | ✅ preserved | cinematic palette, responsive, 0 overflow checks pass |
| 14 | Live site & routing | ✅ verified | 404→SPA redirect works; SEO limit documented |
| 15 | Automated data sync | 🔲 not started | requires new workflow |
| 16 | Automated publishing | 🔄 this release | see `DEPLOYMENT_REPORT.md` |
| 17 | Final deliverables | 🔄 12 reports | see §5 |

---

## 2. Exact numbers

### Catalogue

| Metric | Before | **Now** |
| --- | ---: | ---: |
| **Published titles** | 40,015 | **87,227** |
| Movies | 27,610 | **75,139** |
| Series | 10,567 | **10,252** |
| Anime | 1,838 | **1,836** |
| People | 20,000 | 20,000 |
| Genres / languages | 28 / — | 28 / 130 |

### Moderation (policy v2.1)

| | Count | Public? |
| --- | ---: | --- |
| SAFE — published | **87,227** | yes |
| REVIEW — staged/held | **1,338** | **never** |
| REJECTED — excluded | **17** | **never** |
| Anime SAFE | **1,836** | yes |
| Anime REVIEW | **620** | never |
| Anime REJECTED | **544** | never |

### Episodes & playback

| Metric | Count |
| --- | ---: |
| Series with verified episode files | **10,247 / 10,252 (99.95%)** |
| Series with no episode data (shown honestly) | 5 |
| Verified episodes | **835,947** |
| Season groups inspected | 30,657 |
| Duplicate episodes | **0** |
| Titles with verified internal playback | 26 |
| Subtitle tracks | 15 |

### Enrichment (CC0 filmmap)

| Metric | Count |
| --- | ---: |
| Rows scanned | 37,259 |
| Records enriched into catalogue | **23,560** |
| Staged (not in catalogue, all held) | 10,728 |
| Evidence-verified filming locations | 479 |
| Wikipedia-derived locations | 18,841 |
| Countries filled where empty | 92 |
| Catalogue packs modified by enrichment | **NONE** |

---

## 3. What is genuinely blocked

Only three blockers, each requiring an action **only the account owner can take**.

### 3.1 Google sign-in — removed

- **Status:** removed permanently on 2026-12-08.
- **Removed:** Google Identity Services loader, `AuthContext`, `SignInModal`, auth service, and the watch gate in `TitleDetails`.
- **Behaviour:** browsing, search, detail pages, playback and local watchlist/ratings work without any account.
- **Provider config:** no Google OAuth client id, secret, callback, Supabase auth provider, or dashboard setting is used.
- **Evidence:** `reports/GOOGLE_LOGIN_REMOVAL.md`.
- **Do not reintroduce** Google login or a replacement provider without explicit product approval.

### 3.2 Fresh 2025–2026 titles — needs a TMDB API key

Only **22 titles from 2025** and **4 from 2026** clear the import gates. Cause is the age of the local extract: `status !== 'Released'` rejects 26,038 rows, most of them upcoming titles. A fresh TMDB pull is required; no key was supplied and none was invented.

### 3.3 Subtitles — needs a licence decision + API key

- `OPENSUBTITLES_API_KEY` not present
- Licence gate **defaults to reject** — no subtitle was downloaded or claimed
- Details: `reports/SUBTITLE_COVERAGE_REPORT.md`

---

## 4. Not started (honest)

| Item | Why |
| --- | --- |
| Scheduled sync workflows (§15) | Deferred to next release; needs a decision on cadence and which sources |
| Cross-source episode verification (IMDb ↔ TVmaze) | Needs a second comparison pass; not implemented |
| Portrait pipeline applied at scale | Written but **0 applied** — needs licence verification per image |
| RightsAtlas data | No licence granted — methodology only |

---

## 5. Deliverables

| Report | Status |
| --- | --- |
| `CATALOG_EXPANSION_REPORT.md` | ✅ new |
| `CLASSIC_ANIMATION_REPORT.md` | ✅ new |
| `EPISODE_COMPLETENESS_REPORT.md` | ✅ new |
| `GOOGLE_AUTH_IMPLEMENTATION_REPORT.md` | ✅ superseded — Google login removed |
| `GOOGLE_LOGIN_REMOVAL.md` | ✅ new |
| `CONTENT_MODERATION_REPORT.md` | ✅ new |
| `ACTOR_PORTRAIT_REPORT.md` | ✅ new |
| `API_PROVIDER_INTEGRATION_REPORT.md` | ✅ new |
| `SUBTITLE_COVERAGE_REPORT.md` | ✅ new |
| `PLAYBACK_SOURCE_AUDIT.md` | ✅ new |
| `SECURITY_AUDIT.md` | ✅ new |
| `DEPLOYMENT_REPORT.md` | ✅ new |
| `CINEMAX_MASTER_PROGRESS.md` | ✅ this file |
| `CC0_IMPORT_REPORT.md` · `WIKIDATA_MATCHING_REPORT.md` | ✅ Phase 1 |
| `REPOSITORY_DISCOVERY_REPORT.md` · `DATA_EXTRACTION_REPORT.md` | ✅ Phase 1 |
| `LICENSE_AND_PERMISSION_AUDIT.md` · `CINEMAX_INTEGRATION_PLAN.md` | ✅ Phase 1 |

---

## 6. Quality gate for this release

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ pass |
| `npm run lint` | ✅ **0 errors** (7 pre-existing warnings) |
| `npm run data:validate` | ✅ **0 errors**, 1 expected warning |
| `npm run test:policy` | ✅ **42/42** |
| `npm run test:site` | ✅ **52/52** |
| `npm run build` | ✅ pass, `titles=87227 people=20000` |

---

## 7. Recommended next steps

1. **Publish this release** — every check is green.
2. Keep Google sign-in removed; no OAuth client id is required.
3. Add a scheduled sync workflow for 2025–2026 discovery.
4. Decide the subtitle licence policy to unblock OpenSubtitles.
5. Run the portrait dry-run at scale before applying any image.
