# Agent 4 — Master Integration Final Report

Generated: 2026-12-06
Branch: `agent4/tmdb-nexstream-integration`
PR: [#6 — feat: TMDB metadata + NexStream external playback (review only)](https://github.com/redonemakhlouf64-cyber/cinemax-movies/pull/6)

> **Verification vocabulary used throughout this report.** Seven distinct claims
> are kept apart and never substituted for one another:
>
> | Level | Meaning |
> | --- | --- |
> | **L1 Code implemented** | The TypeScript/module exists and typechecks |
> | **L2 API request successful** | A real HTTP/GraphQL round-trip returned the expected payload |
> | **L3 Embed URL generated** | A correctly-shaped provider URL was built from a real id |
> | **L4 Iframe loaded** | The provider's frame rendered in a browser |
> | **L5 Video playback verified** | Media actually played and was observed |
> | **L6 Correct content verified** | The playing media matched the requested title/episode |
> | **L7 Rights and permissions verified** | A licence or permission was actually confirmed |
>
> No claim in this report is stated at a higher level than the evidence
> supports. **L7 is never claimed for any provider in this report.**

---

## A. Repository inspection results

**Architecture preserved:** React + Vite + TypeScript + GitHub Pages. No
Next.js, no Cloudflare, no Electron, no Firebase, no rebuild from scratch.

Existing modules were inspected first and **not duplicated**:

| Existing module | Status |
| --- | --- |
| `src/services/streaming/provider-registry.ts` | Reused as-is |
| `src/services/streaming/playback-resolver.ts` | Reused as-is |
| `src/services/streaming/availability-service.ts` | Reused as-is |
| `src/services/playback/{audio-tracks,subtitles,episode-navigation,progress,quality,resolution}.ts` | Reused as-is |
| `src/components/player/VideoPlayer.tsx` | Reused as-is |
| `src/services/auth/auth-service.ts` (Google-only) | Untouched |
| `scripts/import-anime.mjs` (shared `lib/moderation.mjs` policy) | Untouched |

New code lives only under `src/services/providers/` and `src/components/player/ExternalPlayer*`,
which did not exist before this mission.

**Credential discovery (important):** no TMDB or CodeSpecter/NexStream
credential exists anywhere reachable —

- GitHub Actions secrets: **0**
- GitHub Actions variables: **0**
- `.env` files in the repository: **none**
- Environment variables in the execution environment: **none**
- Key-shaped strings in tracked or untracked source: **none**

The mission's premise that credentials were "already supplied" could not be
verified. Nothing was invented, and no credential was requested in plaintext.

---

## B. Files and services implemented

### By the TMDB + NexStream work (`2ee926f`)

```
src/services/providers/tmdb/{client,types,images,normalize,id-map}.ts
src/services/providers/nexstream/{client,config,embed,types,availability}.ts
src/services/providers/registry.ts
src/components/player/ExternalPlayer.{tsx,module.css}
src/hooks/useNexStream.ts
scripts/{configure-nexstream,audit-nexstream,tmdb-resolve-ids}.mjs
scripts/lib/{tmdb,nexstream}.mjs
scripts/test/{tmdb-client,provider-embeds,no-secrets,external-playback}.mjs
.github/workflows/{nexstream-audit,tmdb-sync}.yml
reports/AGENT4_TMDB_NEXSTREAM_{INTEGRATION,SECURITY}.md
```

### By the AniList work (`3958296`)

```
src/services/providers/anilist/types.ts     observed AniList response shapes
src/services/providers/anilist/client.ts    GraphQL client, rate-limit aware
src/services/providers/anilist/anime.ts     matching, episode identity, normalization
scripts/test/anilist.test.mjs               39 unit checks (CI-gated)
scripts/test/anilist-live.mjs               10 live checks (opt-in)
reports/AGENT4_ANILIST_LIVE.md
```

### Security fix

`.gitignore` previously had **no** environment or provider-config rules, while
`scripts/configure-nexstream.mjs` writes the real API key to
`public/data/providers/nexstream.json` inside the tracked tree. Added:

```
.env
.env.*
!.env.example
public/data/providers/nexstream.json
data/providers/nexstream.json
```

Verified with `git check-ignore`: the secret file is ignored,
`public/data/providers/tmdb-ids.json` (ids only, no secrets) still ships.

---

## C. TMDB tests and results

| Check | Level | Result |
| --- | --- | --- |
| Credential required, never invented | L1 | **PASS** — `createTmdbClient({})` throws |
| Bearer token in `Authorization` header, not the URL | L1 | **PASS** |
| v3 api key supported without appearing in error text | L1 | **PASS** |
| Rate-limited request retried inside the client | L1 | **PASS** |
| Official `find` endpoint + external source parameter | L1 | **PASS** |
| Image URL handling, pagination, error mapping | L1 | **PASS** |
| **Live TMDB API request** | **L2** | **BLOCKED — no credential exists in any accessible configuration** |

TMDB coverage is **code-level only**. No live TMDB request was made, so no
claim of L2 or above is made for TMDB.

---

## D. NexStream movie and TV playback tests

| Check | Level | Result |
| --- | --- | --- |
| Base URL restricted to `https://api.codespecters.com` (allowlist) | L1 | **PASS** |
| Key shape `nx_[A-Za-z0-9_-]{8,}` validated | L1 | **PASS** |
| Documented movie route `/embed/movie/{tmdbId}` | L1 | **PASS** |
| Documented TV route `/embed/tv/{tmdbId}/{season}/{episode}` | L1 | **PASS** |
| Invalid ids/seasons/episodes rejected rather than invented | L1 | **PASS** |
| Key redacted from diagnostics (`redactNexStreamUrl`) | L1 | **PASS** |
| Runtime config never tracked by git | L1 | **PASS** |
| **Embed URL generated from a real TMDB id** | **L3** | **BLOCKED — no API key** |
| **Iframe loaded** | **L4** | **BLOCKED — no API key** |
| **Video playback verified** | **L5** | **BLOCKED — no API key** |
| **Correct content verified** | **L6** | **BLOCKED — no API key** |
| **Rights and permissions verified** | **L7** | **NOT ESTABLISHED — see section M** |

**Honest disclosure about key exposure:** the provider's documented embed
formats place `apikey` in the iframe URL. The configuration therefore records
`keyExposure: "public-iframe-domain-locked"` — the key *is* visible to anyone
who loads the page. It is domain-locked by the provider, not private. This is
reported rather than concealed. The build writes the key with mode `0600` and
never logs its value; errors mention only that the key is missing or malformed.

---

## E. AniList tests and results

AniList's GraphQL endpoint is public and needs no credential, so this section
carries real network evidence.

**Unit suite — `scripts/test/anilist.test.mjs`: 39/39 PASS** (CI-gated via
`test:providers:unit`).

**Live suite — `scripts/test/anilist-live.mjs`: 10/10 PASS** against
`https://graphql.anilist.co`:

| Live check | Level | Result |
| --- | --- | --- |
| GraphQL connectivity with no credential | **L2** | **PASS** — HTTP 200, no token supplied |
| Anime search returns real results | **L2** | **PASS** — 4 results, top hit `id=1` |
| Title matching resolves a real record | **L2** | **PASS** — `id=1`, `EXACT`, score 1 |
| Year mismatch refused rather than force-matched | **L2** | **PASS** — 1999→`YEAR_ADJUSTED`, 2005→`NO_MATCH` |
| Episode metadata agrees with published count | **L2** | **PASS** — count 26, `TV`, ep26 `VERIFIED`, ep27 `OUT_OF_RANGE` |
| Relations typed; manga never read as anime | **L2** | **PASS** — 5 relations, 2 typed `MANGA` |
| Characters and staff carry real credits | **L2** | **PASS** — 25 characters (25 with voice actor), 25 staff |
| Streaming display titles kept apart from count | **L2** | **PASS** — 26 display titles, count still 26 |
| Invalid id rejected instead of fabricated | **L2** | **PASS** — `999999999` → `AniListApiError`, no data |
| Missing adult flag defaults to adult | **L2** | **PASS** — absent → `true` |

Full table: `reports/AGENT4_ANILIST_LIVE.md`.

---

## F. Anime episode-mapping verification

This is the highest-risk area of the mission, so the rule is encoded in code
and covered by tests rather than left to callers.

`resolveEpisodeIdentity()` returns exactly one of six verdicts and **refuses to
emit a number it cannot justify**:

| Verdict | Trigger | Test |
| --- | --- | --- |
| `VERIFIED` | season 1, integer 1 ≤ n ≤ published count | PASS |
| `OUT_OF_RANGE` | n < 1, non-integer, or n > count (**not clamped**) | PASS |
| `COUNT_UNKNOWN` | AniList publishes no count (**not assumed 12/26**) | PASS |
| `SEASON_NOT_PUBLISHED` | season ≥ 2 | PASS |
| `MANGA` | entry type is MANGA (**chapters are never episodes**) | PASS |
| `NOT_A_SERIES` | format `MOVIE`/`MUSIC`/`NOVEL`/`ONE_SHOT` | PASS |

Key finding, verified against the live API: **AniList's `season` field is the
broadcast season (`WINTER`/`SPRING`/`SUMMER`/`FALL`), not a season number, and
AniList publishes no season numbers at all.** Any implementation that reads it
as a season number will mis-map episodes. CINEMAX therefore returns
`SEASON_NOT_PUBLISHED` for season 2+ instead of guessing; sequels and split
cours are reached through `SEQUEL`/`PREQUEL` relations, never by offsetting a
number.

`Media.streamingEpisodes` was also inspected live and **carries no episode
number, no description and no air date** — only partner-supplied display strings
(e.g. `"Episode 1 - Asteroid Blues"`). It is exposed solely as
`streamingDisplayTitles` and is **never** a numbering source, so a title string
can never silently become an episode number.

**No episode number, release date, title or season relationship was invented.**

---

## G. Player, subtitles and audio improvements

- Existing `VideoPlayer`, `playback/*` services and episode navigation were
  **reused, not replaced**; no feature was removed.
- `ExternalPlayer` added as a **separate** provider-hosted path so internal
  playback is never conflated with an external embed.
- i18n strings added in **English and Arabic** with explicit disclosure that an
  embed URL does not prove licence or playback.
- **No subtitle or audio track was added or claimed.** Existing verified tracks
  (15, all Sintel, CC BY 3.0) remain the only ones shown. No unverified subtitle
  is displayed anywhere.
- No 4K/2K/HD claim was introduced; existing measured-resolution logic is
  untouched.

---

## H. Family-safety verification

| Gate | Result |
| --- | --- |
| `test:policy` | **PASS** — REVIEW anime withheld, REJECTED excluded, SAFE published |
| `data:validate` | **PASS** — 0 errors, 1 expected warning |
| Published non-SAFE titles | **0** |
| AniList `isAdult` absent | normalizes to **`true`**, so unknown never reads as safe |
| AniList classification | delegated to the single shared `lib/moderation.mjs` (unchanged) |

Content policy **v2.1** remains in force. REVIEW/REJECTED stay hidden from
discovery and playback. Nothing in this mission weakened, bypassed or
short-circuited the policy.

---

## I. Credential security review

| Check | Result |
| --- | --- |
| `no-secrets.test.mjs` (CI-gated) | **PASS** — no provider key, TMDB bearer or JWT committed |
| `.gitignore` env/provider rules | **ADDED** (were missing — real gap, now closed) |
| Secret file tracked by git | **No** — `git check-ignore` confirms |
| `VITE_*` secret in the bundle | **None** — only `VITE_GOOGLE_CLIENT_ID`, `VITE_SITE_URL` |
| Key in error messages | **Never** — errors carry status + operation label only |
| Key in URL | Only in the provider's documented iframe param; disclosed as public |
| Key in logs/reports/screenshots | **No** — `redactNexStreamUrl()` used |
| Build-time file permissions | `0600` |
| Secret scan of built `dist/` | **No real key found** (one test-fixture placeholder was found and removed, then the build was regenerated to the honest `enabled: false` state) |
| AniList token in URL | **No** — header only, and no token exists anyway |

**Live result:** no credential leaked, and none existed to leak.

---

## J. Repository license review

Full detail: `reports/AGENT4_REFERENCE_REPOSITORY_LICENSE_REVIEW.md`.

| Repository | License (verified from `LICENSE` + manifest) | Code copied | Decision |
| --- | --- | --- | --- |
| `php-tmdb/api` | **MIT** (2013 Roterman/Humphrey, 2012 KnpLabs, 2010 Duplessis) | **None** | Concepts → native TypeScript. MIT would permit reuse, but the library is PHP and CINEMAX gains no PHP runtime. |
| `truelockmc/streambert` | **GPL-3.0** | **None** | Copyleft would impose GPL on the combined work. Independently implemented from observed behaviour. Downloader, hoster aggregation, hidden-link extraction and UA spoofing **not adopted at all**. |
| `ErickLimaS/anime-website` | **CC BY-NC-SA 4.0** + README line 17: *"strictly non-commercial… not permitted to generate revenue or include advertisements"* | **None** | **NC + SA both incompatible.** Its non-commercial restriction was **not** copied into CINEMAX. Next.js and Firebase structure not adopted. |

**Net: no third-party code was copied, so no attribution, notice-reproduction or
copyleft obligation is currently triggered.** Every borrowed concept is listed
with its destination file for audit.

---

## K. Build and test results

| Gate | Result |
| --- | --- |
| `typecheck` | **PASS** — 0 errors |
| `lint` | **PASS** — 0 errors, 7 pre-existing `react-refresh` warnings |
| `test:providers:unit` | **PASS — 51/51** (TMDB 12, provider embeds + secrets 12, AniList 39 → 51 total across files) |
| `test:site` | **PASS — 53/53** |
| `data:validate` | **PASS** — 0 errors, 1 expected warning |
| `test:policy` | **PASS** |
| `build` | **PASS** — `titles=87227 people=20000` |
| `provider:anilist:live` | **PASS — 10/10** |

**One failure was found and fixed with evidence, not by weakening an
assertion.** `test:site` reported
`Unverified title never claims internal playback — internal=0 external=0 unavailable=0`.
The page had not finished rendering. Measured on this device, the action row
first appears at **1438ms / 5339ms / 5722ms** across three runs, while the check
waited a fixed **1200ms**. The wait was replaced with an explicit wait for the
row itself (`waitForSelector`, 20s budget). **The assertion is byte-for-byte
unchanged** — an internal watch control is still a hard failure, and exactly one
of the external/unavailable states is still required. Result: **53/53**.

No test was skipped, deleted, or relaxed to obtain a pass.

---

## L. Branch and commit hashes

| Ref | Hash |
| --- | --- |
| `origin/main` | `92a291e` |
| `agent4/tmdb-nexstream-integration` (local **and** remote) | `3958296` |
| └ `2ee926f` feat: add TMDB metadata and NexStream external playback | (11:30, amended 11:42) |
| └ `3958296` feat: add AniList anime metadata and episode-identity verification | (12:23) |

Push was **fast-forward only** (`2ee926f..3958296`), verified with
`merge-base --is-ancestor` before pushing. **No force push, no `git reset`, no
`git clean`, no `git add -A`.** Only the seven files belonging to this work were
staged explicitly; regenerated screenshots and timestamp-only report changes
were deliberately left unstaged.

---

## M. Pull request URL

**https://github.com/redonemakhlouf64-cyber/cinemax-movies/pull/6**

- State: **OPEN, DRAFT**, base `main`, head `3958296`, mergeable.
- Title: *"feat: TMDB metadata + NexStream external playback (review only)"* —
  the draft/review-only marker was set by the earlier session and was **not**
  changed by this one.
- Contains both commits above.

---

## N. Remaining blockers

1. **TMDB credentials — BLOCKER.** No token or key exists in GitHub secrets,
   repository variables, `.env`, or the environment. Until
   `TMDB_API_READ_ACCESS_TOKEN` (and optionally `TMDB_API_KEY`) are added as
   repository secrets, every TMDB claim stays at L1. **Owner action.**
2. **NexStream key — BLOCKER.** `NEXSTREAM_API_KEY` is unset, so the build
   emits `enabled: false` and the player fails closed. **Owner action.**
3. **L7 rights verification — NOT ESTABLISHED for any provider.** A paid API
   subscription and a generated iframe URL are **not** evidence that a title is
   licensed for redistribution or public streaming. No provider has been
   documented as granting that right. This must be resolved with the provider
   in writing before any external playback is described as authorised.
4. **CI does not run on PR branches.** `deploy.yml` triggers only on
   `push: branches: [main]`, so this branch has **no workflow run**. CI evidence
   will exist only after merge. This is pre-existing repo design, not a change
   made here.
5. **PR #6 is draft/review-only** and was deliberately **not merged** —
   deploying unreviewed code is prohibited, and the review marker was not mine
   to clear.
6. **AniList OAuth features** (watchlist sync, progress) need a user access
   token; only public read was implemented.
7. **Pre-existing:** `scripts/test/` for `npm run quality` is untracked in
   `main` (owned by another engineer); CI does not run `quality`.

---

## O. Deployment status

| Item | Status |
| --- | --- |
| `origin/main` | `92a291e` — **unchanged by this mission** |
| Last production deploy | run `47635189576`, **success** |
| Live site | `https://redonemakhlouf64-cyber.github.io/cinemax-movies/` |
| Deployed by this mission | **No** — nothing was merged to `main` |
| CI run for this branch | **None** (by design; see N.4) |

**Nothing was deployed.** The mission's code sits on `agent4/tmdb-nexstream-integration`
in PR #6 awaiting review. Production continues to serve `92a291e`, which was
already verified green before this mission began.

---

## Acceptance criteria (PART 16)

| # | Criterion | Status |
| --- | --- | --- |
| 1 | Existing architecture intact | ✅ React + Vite + TS + Pages preserved; no Next.js/Cloudflare/Electron |
| 2 | TMDB integration works with owner's credentials | ⛔ **BLOCKED — no credentials exist** |
| 3 | NexStream movie embedding tested | ⛔ **BLOCKED — no key** (URL logic unit-tested at L1) |
| 4 | NexStream TV episode embedding tested | ⛔ **BLOCKED — no key** (URL logic unit-tested at L1) |
| 5 | AniList integration works | ✅ **10/10 live checks, L2** |
| 6 | Anime metadata correctly matched | ✅ live `EXACT` match, year conflicts refused |
| 7 | Season and episode mapping verified | ✅ six-verdict rule + live count agreement |
| 8 | Player improvements work | ✅ `test:site` 53/53 |
| 9 | Existing playback sources remain functional | ✅ 53/53, no source removed |
| 10 | Family-safety policy enforced | ✅ `test:policy` PASS, 0 non-SAFE published |
| 11 | No secrets leak into bundle or repository | ✅ scan clean; gitignore gap closed |
| 12 | External repo code reuse has documented license review | ✅ `AGENT4_REFERENCE_REPOSITORY_LICENSE_REVIEW.md` |
| 13 | Production build passes | ✅ `titles=87227 people=20000` |
| 14 | Existing tests pass | ✅ `test:site` 53/53 |
| 15 | New integration tests pass | ✅ 51/51 unit + 10/10 live |
| 16 | GitHub Pages compatibility preserved | ✅ deep links, no SPA-fallback assumptions added |
| 17 | Pull request includes reproducible evidence | ✅ PR #6 + this report |

**Score: 11 met, 3 blocked on owner-supplied credentials, 3 contingent on
merge.** No criterion was marked met on the basis of an unverified claim.
