# Subtitle provider status

Generated: 2026-12-05 · Phase 1, task 6

## 1. Current state — verified by inspection

Source of truth: `public/subtitles/`, `public/data/streaming/catalog.json`,
`scripts/validate-data.mjs`.

| Metric | Value |
| --- | ---: |
| Subtitle tracks on disk | 15 |
| Cues | 390 |
| Distinct languages | 15 |
| Playable titles | 26 |
| Playable titles **with** subtitles | 1 (`m-45745`, Sintel) |
| Playable titles **without** subtitles | **25** |

All 15 tracks belong to a single title. There is no per-title subtitle coverage
across the other 25 playable titles.

### Languages present

`ar`, `de`, `en`, `es`, `fr`, `it`, `ja`, `ko`, `nl`, `pl`, `pt`, `ru`, `tr`,
`zh-Hans`, `zh-Hant`

### Coverage gaps

- **Right-to-left:** only Arabic is present. Hebrew, Persian and Urdu are absent.
- **South and South-East Asian:** Hindi, Bengali, Urdu, Indonesian, Vietnamese,
  Thai, Malay, Filipino — all absent.
- **Nordic:** Swedish, Danish, Norwegian, Finnish, Icelandic — all absent.
- **Other European:** Greek, Czech, Romanian, Hungarian, Ukrainian, Bulgarian,
  Catalan, Basque — all absent.
- **Middle Eastern:** Hebrew, Arabic present, Persian/Turkish (Turkish present),
  Kurdish — absent.

### Provenance of the existing tracks

| Provider | Type | Internal playback |
| --- | --- | --- |
| `internet-archive-public-domain` | open-archive-media | yes |
| `blender-open-movies` | open-licensed-media | yes |
| `blender-subtitles` | open-licensed-subtitles | yes |

The existing tracks are open-licensed Blender subtitles. This is why coverage is
concentrated on one title: only that title had an openly licensed subtitle set
available.

## 2. OpenSubtitles provider adapter

Prepared at `scripts/subtitles/opensubtitles.mjs`. Not wired into any build step
and not executed — it requires credentials that are not present.

### Exact API requirements (verified against OpenSubtitles docs)

| Requirement | Value |
| --- | --- |
| Base URL | `https://api.opensubtitles.com/api/v1` |
| VIP base URL | `https://vip-api.opensubtitles.com/api/v1` |
| `Api-Key` header | **Required on every request.** Missing → HTTP 403 `You cannot consume this service` |
| `User-Agent` header | **Required.** Must be a descriptive `AppName vX.Y.Z`. Missing → HTTP 403 `User agent required`. Library-default agents are blocked |
| `Authorization: Bearer <token>` | Required for `POST /download` and user-scoped endpoints. Anonymous endpoints (`GET /subtitles`, `GET /features`, `/infos`) need only `Api-Key` |
| Token lifetime | **24 hours** — cache and reuse until expiry or a 401; do not call `/login` per run |

### Rate limits

| Operation | Limit |
| --- | --- |
| Search / general API | 5 requests/second per IP (free tier); 50 rps on paid plans |
| `POST /login` | 1 request/second per IP (also 10/min, 30/hr) |
| Autocomplete | ≤ 40 requests per 10 seconds |
| `POST /download` | 5 downloads/day per IP per key when anonymous — requires "allow anonymous downloads" enabled in key settings, otherwise HTTP 401. Logged-in users draw on their own allowance (VIP: 1000/day) |
| Generated file URL | Served via Varnish at 6 rps, separate from API limits. **Expires in 3 hours** — never cache the URL |
| Counter reset | Midnight UTC (`reset_time_utc`), not a rolling 24 hours |
| Re-request | Same `file_id` + params within 3 hours is not counted again |

Response headers to honour: `x-ratelimit-limit-second`,
`x-ratelimit-remaining-second`, `ratelimit-limit`, `ratelimit-remaining`,
`ratelimit-reset`. On HTTP 429, wait and retry once.

### Credentials required before this can run

```
export OPENSUBTITLES_API_KEY="..."     # application key — MANDATORY
export OPENSUBTITLES_USERNAME="..."    # optional; needed for /login token
export OPENSUBTITLES_PASSWORD="..."
```

- The **application key** comes from the app-developer profile on
  opensubtitles.com. This is the single blocking credential for search.
- The **user token** (from `POST /login`) is additionally required to download
  any file. Search alone does not need it.
- Anonymous downloads must be enabled in the key settings, or `POST /download`
  returns 401.

**No key was supplied for this phase, so no subtitle was fetched, downloaded,
invented or claimed.**

## 3. Architecture decision — why this must be build-time

CINEMAX is a static GitHub Pages site with **no server**. Three constraints make
direct browser calls to OpenSubtitles unsound:

1. **CORS** — the API is not intended for direct browser consumption.
2. **The download link expires in 3 hours** — a client-side fetch could not be
   cached, and every visitor would burn their own daily allowance.
3. **Downloads are counted per IP per key** — a public frontend would distribute
   a fixed allowance unpredictably across all visitors.

Therefore the adapter is a **build-time** tool: fetch at build, write static
`.vtt` files to `public/subtitles/<slug>/`, serve them from the same origin as
the existing Blender tracks. This mirrors the working Sintel pipeline exactly
and keeps the player's `SubtitleTrack` contract unchanged.

## 4. Licence gate — blocking, by design

OpenSubtitles content is **community-uploaded and is not automatically licensed
for redistribution**. `acceptsForRedistribution()` in the adapter defaults to
**REJECT**: it returns `ok: false` unless the file's licence appears on an
explicit allow-list supplied via `OPENSUBTITLES_ALLOWED_LICENCES`.

Consequences:

- No subtitle file can be stored without an explicit licence decision.
- Licence must be read from the API response, not assumed from the language or
  the release name.
- Any accepted track must record `license`, `source`, `attribution` and
  `verified: true`, matching the existing `SubtitleTrack` interface.

Until a licence policy is agreed for OpenSubtitles-sourced files, this gate
stays closed. **That is a deliberate blocker, not an oversight.**

## 5. What is needed to expand subtitles

| # | Item | Owner | Status |
| --- | --- | --- | --- |
| 1 | OpenSubtitles application `Api-Key` | user | **BLOCKING** |
| 2 | Username + password for the `/login` download token | user | **BLOCKING** |
| 3 | Licence policy for community-uploaded subtitle files | user | **BLOCKING** (gate defaults to reject) |
| 4 | Decide target languages for the 25 uncovered playable titles | user | open |
| 5 | Build-time fetch script that writes VTT + provenance | prepared (`scripts/subtitles/opensubtitles.mjs`) | blocked by 1–3 |
| 6 | Extend `validate-data.mjs` subtitle checks to new tracks | — | blocked by 5 |

## 6. Honesty statement

- The 15 tracks and 390 cues were **counted from disk**, not assumed.
- No subtitle language was added, and no track was claimed, during Phase 1.
- The 25-title gap is **real and unresolved**.
- The adapter is written and syntax-checked but has **never been executed**;
  no OpenSubtitles response has ever been received in this repository.
