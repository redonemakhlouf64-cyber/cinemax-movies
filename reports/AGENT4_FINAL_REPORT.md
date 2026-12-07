# Agent 4 — Master Integration Final Report

Updated: 2026-12-07
Branch: `agent4/tmdb-nexstream-integration`
PR: [#6 — feat: TMDB metadata + NexStream external playback](https://github.com/redonemakhlouf64-cyber/cinemax-movies/pull/6)

> **Verification vocabulary.** Claims are kept at the level the evidence
> supports and are never substituted for one another.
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
> **L5 is not claimed. L7 is never claimed for any provider in this report.**

---

## A. Architecture and repository state

The existing architecture was preserved: React + Vite + TypeScript + GitHub
Pages. No Next.js, Cloudflare, Electron, Firebase, or rebuild from scratch was
introduced.

Existing modules were reused rather than duplicated, including the streaming
provider registry, playback resolver, availability service, player components,
audio/subtitle/episode/progress modules, Google-only auth service, and the
shared moderation policy. New code lives under `src/services/providers/` and
`src/components/player/ExternalPlayer*`, plus the server-side scripts and
workflows listed below.

The branch contains the TMDB + NexStream integration, the AniList metadata and
episode-identity work, and the release evidence. It is based on the latest
`origin/main` at the time of this report.

---

## B. Credential routing

No credential value is written in this report, any committed JSON, the browser
bundle, or test output.

| Credential / variable | Consumed by | Location | Browser-visible? |
| --- | --- | --- | --- |
| Supplied 32-hex TMDB v3 key (`TMDB_API_KEY`) | `scripts/tmdb-resolve-ids.mjs`, `scripts/tmdb-enrich.mjs`, `scripts/verify-tmdb-ids.mjs`, TMDB sync workflow | GitHub Actions secret; gitignored `.env.local` for local runs | No |
| `TMDB_API_READ_ACCESS_TOKEN` (v4 bearer, optional) | Same TMDB client, only when no v3 key is supplied | GitHub Actions secret if configured | No |
| Supplied `nx_…` NexStream key (`NEXSTREAM_API_KEY`) | `scripts/configure-nexstream.mjs` at dev/build; `scripts/audit-nexstream.mjs` for audits | GitHub Actions secret; gitignored `.env.local` | **Yes**, in the documented provider iframe URL; domain-locked, not secret |
| `NEXSTREAM_BASE_URL` | Provider config and audit | GitHub Actions variable or documented default | Yes (public origin) |

The v3 key is sent as `?api_key=…`. The bearer token is sent as
`Authorization: Bearer …`. When both are present, the client prefers the v3
key so a stale bearer-token secret cannot override a working key. Error objects
expose endpoint and status, never the request URL or credential.

The GitHub Actions secrets `TMDB_API_KEY` and `NEXSTREAM_API_KEY` are present.
`TMDB_API_READ_ACCESS_TOKEN` is optional and is not needed for the supplied key.

---

## C. TMDB live results

### Id resolution

A representative batch of 10 existing records was resolved live with strict
title/year matching:

| Type | Records |
| --- | --- |
| Movies | Princess Mononoke, The Equalizer 2, Allied, Miller's Crossing, The Hitchhiker's Guide to the Galaxy, In the Mood for Love |
| TV | Stalker, Ties That Bind, George Lopez, Hunting Season |

Result: **10/10 resolved, 0 unmatched, 0 ambiguous, 0 failed requests.** The
resolver verifies existing movie ids through `/movie/{id}`, falls back to IMDb
`/find` and exact search only when needed, keeps the TV/anime path, and refuses
to guess.

### Independent strict verification

`scripts/verify-tmdb-ids.mjs` re-fetched every published mapping and required an
exact normalized title (or original title) and an exact year.

**18/18 verified, 0 mismatches, 0 failures.** Evidence:
`reports/TMDB_ID_VERIFICATION.md` and `reports/tmdb-id-verification.json`.

The TMDB sync workflow runs the verifier after resolution and before committing,
so a title/year mismatch fails the data job instead of silently publishing a
wrong id.

| Check | Level | Result |
| --- | --- | --- |
| Credential required, never invented | L1 | PASS |
| Bearer token in header, not URL | L1 | PASS |
| v3 key supported without appearing in error text | L1 | PASS |
| Rate-limited request retried | L1 | PASS |
| Official find endpoint and image/pagination handling | L1 | PASS |
| **Live TMDB movie/TV lookup** | **L2** | **PASS** |
| **Published id map exact title/year verification** | **L2** | **PASS — 18/18** |

---

## D. NexStream live results

`scripts/build-nexstream-targets.mjs` generated 12 audit targets from the
published TMDB map and real published episode data: 7 movies and 5 TV openers.
Six anime records without published 1-based episode data were skipped rather
than guessed. The target file contains no provider key.

The audit loaded the documented provider iframe from a real Chromium page whose
frame origin was the owner's GitHub Pages app, so the domain-locked key was
exercised from the intended origin.

| Field | Clean 12-target run (13:55) | Final 12-target run (14:25) | Latest 12-target retry (18:04) |
| --- | ---: | ---: | ---: |
| IDs resolved from the published map | 12/12 | 12/12 | 12/12 |
| URLs generated | 12/12 | 12/12 | 12/12 |
| HTTP 200 responses | 12/12 | 12/12 | 11/12 |
| Provider iframes loaded | 12/12 | 12/12 | 10/12 |
| Provider page titles matching | 12/12 | 11/12 | 6/12 |
| Videos observed | **0/12** | **0/12** | **0/12** |
| Correct video content confirmed | 0/12 | 0/12 | 0/12 |
| Rights status | `PERMISSION_UNKNOWN` | `PERMISSION_UNKNOWN` | `PERMISSION_UNKNOWN` |

### Playback blocker

Where the provider shell resolved sources, it embedded
`https://embedmaster.link/…`. That downstream host returned **403** and sent
`X-Frame-Options: sameorigin`, so Chromium refused to display it. No `<video>`
element appeared in any run.

This is a provider-side playback blocker, not a failure to resolve the id and
not a 200-status claim. The audit keeps three states separate:

1. metadata resolved;
2. provider shell loaded;
3. video actually observed.

Only the first two passed. The integration does **not** claim NexStream
playback works. The external provider remains an external fallback, and
unsupported sources remain unavailable or external-only according to actual
evidence.

The provider is also flaky: later retries loaded fewer frames and matched fewer
titles. The clean run is preserved in
`reports/NEXSTREAM_AUDIT_RUN_HISTORY.md`; the latest retry is the generated
`reports/NEXSTREAM_AUDIT.md` and
`public/data/providers/nexstream-audit.json`. A single retry is not treated as
a reliable availability signal.

---

## E. GitHub Pages build

`deploy.yml` passes the provider key only to the build step. The build runs
`scripts/configure-nexstream.mjs`, which writes
`public/data/providers/nexstream.json`. That file is gitignored, copied into
`dist/`, and read by the browser at runtime to build the iframe URL.

Verified locally:

- `public/data/providers/nexstream.json` is ignored and untracked;
- `dist/data/providers/nexstream.json` is generated after the production build;
- it has `enabled: true`, the approved base URL, a key with the documented
  `nx_…` shape, and `keyExposure: public-iframe-domain-locked`;
- no TMDB credential is in the browser bundle or public JSON;
- the build used `BASE_PATH=/cinemax-movies/` and
  `SITE_URL=https://redonemakhlouf64-cyber.github.io`.

---

## F. Security review

| Check | Result |
| --- | --- |
| `no-secrets.test.mjs` | PASS — no provider key, TMDB bearer, or JWT committed |
| `.gitignore` environment/provider rules | Present — `.env.*` and generated provider config are ignored |
| Secret file tracked by git | No — `git check-ignore` confirms |
| `VITE_*` secret in the bundle | None |
| Key in error messages | Never — status and operation label only |
| Key in reports/JSON | Redacted with `[redacted]` |
| Key in the iframe URL | Yes, by provider design; disclosed as public/domain-locked |
| Secret scan of built `dist/` | No real key found outside the generated runtime config |
| TMDB credentials in browser | None |

The NexStream key is necessarily visible in the browser network panel, the DOM,
and the iframe `src`. It is treated as public-within-the-site, not as a server
secret. Domain locking is the only control; rotation requires a provider action
and a rebuild.

---

## G. Test evidence

| Check | Result |
| --- | --- |
| Lint | 0 errors, 7 pre-existing fast-refresh warnings |
| Typecheck | pass |
| Provider unit tests | 59/59 pass |
| External-playback browser tests | 17/17 pass |
| Full site suite | 53/53 pass |
| Data validation | pass, 0 errors, 1 expected withheld-anime warning |
| Content policy | 42/42 pass |
| Production build | pass |
| TMDB strict verification | 18/18 exact matches |
| NexStream live audit | clean 12/12 shells/titles; latest retry flaky; **0 videos in every run** |
| No-secrets scan | 2/2 pass |

Two initial issues were fixed rather than hidden: the no-secrets scanner was
walking ignored local credentials, and the site assertion assumed `t-86` had no
external provider path. Generated screenshots and validation artifacts from
passing runs are committed as evidence.

---

## H. Rights and limitations

- Rights remain `PERMISSION_UNKNOWN` for every target. A provider subscription
  is not a redistribution or public-performance licence.
- A loaded iframe is not proof of playback, correct video, language, territory,
  or rights.
- The provider iframe is cross-origin; CINEMAX cannot read an authoritative
  playback status or video title label from it.
- The published TMDB map covers 18 records, not the full catalogue. The resolver
  is incremental and does not guess.
- The provider's downstream `embedmaster.link` host currently returns 403 and
  refuses framing. External playback is unavailable until the provider fixes or
  replaces that host.
- No DRM bypass, hidden-link extraction, scraping, fake key, fake source, or
  invented metadata was added.

---

## I. Concurrent work

The concurrent TMDB credential fix is committed as `3bc7f54` and its tests pass.
The generated site-validation evidence was committed from passing runs as
`5a8c6a3`, and the latest NexStream retry/flakiness qualification is committed
as `5a6159f` and `c59d6a4`. There is no active uncommitted work in this
worktree.

The AniList provider files and tests created by parallel work are part of the
branch; they are not modified by the final release step. License review remains
in `reports/AGENT4_REFERENCE_REPOSITORY_LICENSE_REVIEW.md`.

---

## J. Release status

The owner authorized final integration and deployment. The release candidate is
the merge of PR #6 into `main`; the GitHub Pages workflow and the live
verification are recorded in the PR and the release response. This report does
not claim a deployment that has not been observed.

Production: `https://redonemakhlouf64-cyber.github.io/cinemax-movies/`

---

## K. Acceptance summary

| # | Criterion | Status |
| --- | --- | --- |
| 1 | Existing architecture intact | PASS — React + Vite + TS + Pages preserved |
| 2 | TMDB integration works with owner's credentials | PASS — live resolution and 18/18 verification |
| 3 | NexStream movie embedding tested | PASS at L3/L4; 12/12 URLs and clean-run shells |
| 4 | NexStream TV episode embedding tested | PASS at L3/L4; real S1E1 routes and clean-run shells |
| 5 | AniList integration works | PASS — live checks recorded in `AGENT4_ANILIST_LIVE.md` |
| 6 | Anime metadata correctly matched | PASS — exact match, year conflicts refused |
| 7 | Season and episode mapping verified | PASS — six-verdict rule and live count agreement |
| 8 | Player improvements work | PASS — `test:site` 53/53 |
| 9 | Existing playback sources remain functional | PASS — 53/53, no source removed |
| 10 | Family-safety policy enforced | PASS — 42/42, 0 non-SAFE published |
| 11 | No secrets leak into bundle or repository | PASS — scan clean, gitignore rules present |
| 12 | External repo code reuse has documented license review | PASS — license review report |
| 13 | Production build passes | PASS |
| 14 | Existing tests pass | PASS — site 53/53 |
| 15 | New integration tests pass | PASS — provider 59/59, browser 17/17 |
| 16 | GitHub Pages compatibility preserved | PASS — project base path and deep links |
| 17 | Pull request includes reproducible evidence | PASS — PR #6 and reports |

**NexStream playback is not claimed.** The integration is complete and the
provider-side playback limitation is documented; it does not block the rest of
the CINEMAX release.
