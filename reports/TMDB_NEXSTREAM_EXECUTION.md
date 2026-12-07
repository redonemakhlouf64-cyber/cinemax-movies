# TMDB + NexStream live integration execution

Generated: 2026-12-06
Branch: `agent4/tmdb-nexstream-integration`
Pull request: **#6** (kept open; not merged, not deployed)

## 1. What was already in the branch

The branch already contained the documented TMDB client, the resolver job, the
provider URL builder, the external-player component, the watch-page fallback,
the GitHub Pages build wiring, and the redacted audit script. This work extends
those pieces; it does not replace them with a new provider or a new framework.

The React + Vite + TypeScript app and GitHub Pages hosting are unchanged.

## 2. Credential routing

The owner supplied two usable credentials:

- a 32-hex TMDB v3 API key;
- an `nx_…` NexStream key.

They are **not** written into this report, any committed JSON, the browser
bundle, or any test output.

| Credential / variable | Runtime or build step that reads it | Secret/variable location | Browser-visible? |
| --- | --- | --- | --- |
| `TMDB_API_READ_ACCESS_TOKEN` | `scripts/tmdb-resolve-ids.mjs`, `scripts/tmdb-enrich.mjs`, `scripts/verify-tmdb-ids.mjs`, TMDB sync workflow | GitHub Actions secret (optional; if present alongside `TMDB_API_KEY`, the v3 key is preferred) | No |
| Supplied 32-hex TMDB v3 key (`TMDB_API_KEY`) | Same TMDB scripts and workflow. Preferred when both credential forms are present, so a stale bearer token cannot override it. | GitHub Actions secret `TMDB_API_KEY`; local `.env.local` (gitignored) | No |
| Supplied `nx_…` NexStream key (`NEXSTREAM_API_KEY`) | `scripts/configure-nexstream.mjs` at `npm run dev` / `npm run build`; `scripts/audit-nexstream.mjs` for live audits | GitHub Actions secret `NEXSTREAM_API_KEY`; local `.env.local` (gitignored) | **Yes**, inside the documented provider iframe URL. It is domain-locked, not secret. |
| `NEXSTREAM_BASE_URL` | Provider config and audit | GitHub Actions variable or default `https://api.codespecters.com` | Yes (public origin) |

### Why the TMDB key is not treated as a bearer token

A TMDB v3 API key is a 32-character hexadecimal key. It is sent as
`?api_key=…`. A TMDB read-access token is a long JWT-like bearer token sent in
an `Authorization` header. Putting the supplied v3 key into
`TMDB_API_READ_ACCESS_TOKEN` would produce an authentication failure. The
existing client supports both: when both are present it prefers the v3 key,
and it uses the bearer token only when no key is configured.

The GitHub Actions secret `TMDB_API_KEY` is present (verified through `gh
secret list`; values were not read back). The `TMDB_API_READ_ACCESS_TOKEN`
secret is optional and is not needed for the supplied key.

### Local execution

A gitignored `.env.local` was used for the live runs:

```sh
node --env-file=.env.local scripts/tmdb-resolve-ids.mjs …
node --env-file=.env.local scripts/verify-tmdb-ids.mjs --all
node --env-file=.env.local scripts/audit-nexstream.mjs --browser
```

The file is ignored by `.gitignore` and is absent from git history. The
`no-secrets` test now scans only tracked files plus untracked non-ignored files,
so a legitimate local secret file is not mistaken for a committed secret.

## 3. TMDB id resolution

The resolver now:

- verifies existing movie `sourceId` values through TMDB `/movie/{id}`;
- falls back to IMDb `/find` and then an exact movie search only when the direct
  id does not match;
- keeps the existing TV/anime path through IMDb `/find` and exact title/year TV
  search;
- uses the existing one-year release-date tolerance for discovery;
- refuses to guess when no strict match exists.

A representative batch of 10 existing records was resolved live:

| Type | Records |
| --- | --- |
| Movies | Princess Mononoke, The Equalizer 2, Allied, Miller's Crossing, The Hitchhiker's Guide to the Galaxy, In the Mood for Love |
| TV | Stalker, Ties That Bind, George Lopez, Hunting Season |

Result: **10/10 resolved, 0 unmatched, 0 ambiguous, 0 failed requests.** The
published map now contains 18 mappings (10 new plus 8 documented/seed/cached
mappings).

### Independent strict verification

`scripts/verify-tmdb-ids.mjs` re-fetched every published mapping live and
required an exact normalized title (or original title) and an exact year.

**18/18 verified, 0 mismatches, 0 failures.** Evidence:
`reports/tmdb-id-verification.json` and `reports/TMDB_ID_VERIFICATION.md`.

The `tmdb-sync` workflow now runs this strict verifier after resolution and
before committing, so a title/year mismatch fails the data job instead of
silently publishing a wrong id. It verifies up to 50 mappings per run.

## 4. NexStream targets

`scripts/build-nexstream-targets.mjs` builds audit targets from the published
TMDB map and the real published episode data:

- 7 movie targets from verified movie ids;
- 5 TV targets from verified series ids and the first real 1-based
  season/episode in the catalogue;
- 6 skipped: anime records without published 1-based episode data.

The generated file is `config/nexstream-audit-targets.json`; it contains no
provider key. Evidence: `reports/NEXSTREAM_TARGETS.md`.

The TMDB sync and NexStream audit workflows now regenerate this target file
from the current map instead of relying on two hand-written examples.

## 5. Real browser audit

The audit loaded the documented provider iframe from a real Chromium page whose
frame origin was the owner's GitHub Pages app
(`https://redonemakhlouf64-cyber.github.io/cinemax-movies/`), so the
domain-locked key was exercised from the intended origin.

| Field | Result |
| --- | ---: |
| IDs resolved from the published map | 12/12 |
| URLs generated | 12/12 |
| HTTP responses | latest retry 11/12 returned 200 HTML; clean run 12/12 |
| Provider iframes loaded | latest retry 10/12; clean run 12/12 |
| Provider page title matched requested title/episode | clean 13:55 12/12; final 14:25 11/12; latest retry 6/12 |
| Videos observed | **0/12 in every run** |
| Correct video content confirmed | **0/12** |
| Rights status | `PERMISSION_UNKNOWN` for all |

### What the browser actually found

The provider is flaky. In the latest 12-target retry, 10/12 shells loaded and
6/12 exposed the correct requested title or `S01E01` marker. The clean 13:55
run reached 12/12 frames and 12/12 title matches; the final 14:25 run reached
12/12 frames and 11/12 titles. Where the shell resolved
sources, it embedded `https://embedmaster.link/…`. That downstream host
returned **403** and sent `X-Frame-Options: sameorigin`, so Chromium refused to
display it. No `<video>` element existed to observe in any run.

This is a provider-side playback failure, not a failure to resolve the id and
not a 200-status claim. The audit records the three states separately:

1. metadata resolved;
2. provider shell loaded;
3. video actually observed.

Only the first two passed. The integration must not describe the player as
working until the provider fixes or replaces the downstream host.

The full per-target evidence is summarised in
`reports/NEXSTREAM_AUDIT_RUN_HISTORY.md`. The latest generated
`reports/NEXSTREAM_AUDIT.md` and
`public/data/providers/nexstream-audit.json` contain the 18:04 UTC 12-target
retry from the real Pages origin: 12/12 ids and URLs, 11/12 HTTP 200, 10/12
iframes, 6/12 provider title matches, and 0/12 videos. The clean 13:55 run
reached 12/12 frames and 12/12 titles; the final 14:25 run reached 12/12
frames and 11/12 titles. A 14:10 UTC retry
produced 9/12 HTTP 200, 8/12 frames, 5/12 titles, and 0/12 videos. The provider
is flaky; no run observed a video, and the downstream host remains blocked.

## 6. GitHub Pages build configuration

`deploy.yml` passes the provider key only to the build step. The build runs
`scripts/configure-nexstream.mjs`, which writes
`public/data/providers/nexstream.json`. That file is gitignored, copied into
`dist/`, and read by the browser at runtime to build the iframe URL.

Verified locally:

- `public/data/providers/nexstream.json` is ignored and untracked;
- `dist/data/providers/nexstream.json` was generated after the production
  build;
- it has `enabled: true`, the approved base URL, a key with the documented
  `nx_…` shape, and `keyExposure: public-iframe-domain-locked`;
- no TMDB credential is in the browser bundle or public JSON;
- the build used `BASE_PATH=/cinemax-movies/` and
  `SITE_URL=https://redonemakhlouf64-cyber.github.io`.

## 7. Exposure statement

The NexStream key is necessarily present in the iframe URL. It is visible in
the browser network panel, the DOM, and the generated public config. It is
**not a secret** in the deployed site. The provider documents it as
domain-locked and time-limited; domain locking is the only control. If the key
leaks, it remains usable from the allowed origin until it expires or is
rotated, and rotation requires a provider-side action and a rebuild.

TMDB credentials never enter the browser.

## 8. Test results

| Check | Result |
| --- | --- |
| Lint | 0 errors, 7 pre-existing fast-refresh warnings |
| Typecheck | pass |
| Provider unit tests | 59/59 pass |
| External-playback browser tests | 17/17 pass |
| Full site suite | 53/53 pass |
| Data validation | pass (1 expected withheld-anime warning) |
| Content policy | 42/42 pass |
| Production build | pass |
| TMDB id verification | 18/18 exact matches |
| NexStream live browser audit | clean 13:55 12/12 shells and 12/12 titles; final 14:25 11/12 titles; latest retry 10/12 shells, 6/12 titles; **0/12 videos in every run** |

### Failures encountered and resolved

1. **Provider unit test 42 initially failed.** The no-secrets scanner walked
   ignored files and found the legitimate local `.env.local` and generated
   provider config. The scanner now uses git's tracked/untracked non-ignored
   file list, so local credentials are not treated as committed secrets.
2. **Full site check initially failed** because it assumed `t-86` always had no
   provider path. That title is now mapped, so the page correctly showed the
   external fallback. The assertion now requires “no internal claim and either
   an external or honest unavailable state,” which works with and without a
   provider key.
3. **First data-validation run hit the 5-minute tool timeout.** A rerun with a
   larger timeout completed with 0 errors.
4. **The first full-site run timed out on the person route.** It had passed 34
   checks; a clean rerun passed 53/53. The timeout was a device/load flake, not
   a functional failure.

## 9. Rights

`PERMISSION_UNKNOWN` is the truthful status for every live target. A NexStream
subscription does not prove redistribution, public-performance, or
territory rights. No rights claim is made.

## 10. Release state

- PR #6 remains open.
- The integration commit is pushed to PR #6; no merge or deployment is
  performed by this work.
- No fake key, fake source, invented metadata, scraping, or DRM bypass was
  added.
- The external provider remains an external fallback, not a verified internal
  source.
