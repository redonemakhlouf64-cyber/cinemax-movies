# STAR 01 — architecture

Status: **design + dry-run scaffolding only**. Not activated.
Updated: 2026-12-08

## What exists in CINEMAX today (measured, not assumed)

| Fact | Value | Source |
|---|---|---|
| Playback registry | `public/data/streaming/sources.json` | repo `3eb102e` |
| Registered sources | 26 | measured |
| Providers | `internet-archive-public-domain` (25), `blender-open-movies` (1) | measured |
| Authorization state | all 26 `INTERNAL_PLAYBACK_ALLOWED` | measured |
| Declared quality | `standard` 18, `high` 8 — **no 1080p/2K/4K claim** | measured |
| Hosting type | all `native-video` / `native` embedding | measured |
| Hosting platform | GitHub Pages (static) | deploy workflow |

Two consequences follow from this and shape the whole design:

1. **The registry is a file in git, not a database.** There is no write API to
   call. A "repair" is therefore a *patch proposal* — a branch + PR that changes
   one JSON object — never an in-place UPDATE. This makes rollback free
   (`git revert`) and makes it impossible for STAR 01 to mutate production
   silently.
2. **Every source is a direct, rights-cleared media file.** There is no
   embed-only provider and no DRM in the current registry. The scanner still
   implements `EMBED_ONLY` because the schema allows it, but today it should
   never emit that state.

## Components

```
tools/star01/
  star01.py            # CLI: scan | report | repair (repair gated off)
  config.example.json  # limits, timeouts, paths, provider allowlist
  README.md
  data/                # local, gitignored: audit.db (SQLite), scans/
```

`star01.py` is stdlib-only (urllib, sqlite3, json, concurrent.futures) so it
runs on a bare Termux install. `ffprobe` is used only if present.

### scan — read-only by construction

The command opens `sources.json` for reading and never writes to `public/`.
It produces:

- `data/audit.db` — append-only `check` rows, one per source per scan
- `data/scans/<scan_id>.json` — the machine report
- `reports/star01-scan-latest.md` — human report (only when `--emit-report`)

### report — aggregation only

Reads `audit.db` and `sources.json`. Never touches the network. Emits JSON and
Markdown with totals, per-provider health, trend vs the previous scan, and
sources whose state changed.

### repair — present but disabled

Implemented as a stub that refuses unless **both** conditions hold:

1. `config.json` contains `"activation": {"playback_pilot_passed": true}`,
2. the caller passes `--i-have-approval`.

Even then it cannot write to `main`: it can only create a branch and a patch,
and it re-verifies the candidate through the full ladder before doing so.
This encodes the activation gate rather than relying on discipline.

## Verification ladder

A source is `WORKING` only if it passes every stage required for its type.

| # | Stage | Evidence recorded |
|---|---|---|
| 1 | Reachability | DNS/TLS/connect result, final URL after redirects |
| 2 | Response | status, `content-type`, `content-length`, redirect chain |
| 3 | Range support | `206` + `Content-Range` for a `bytes=0-2047` probe |
| 4 | Container | first bytes match `ftyp`/`moov`/`webm`/`matroska`; or ffprobe if installed |
| 5 | Duration/type | declared duration within ±10% of registry value; mime is video |
| 6 | Identity | registry title ↔ source provenance; **cannot** be frame-verified for a bare MP4, so identity is `VERIFIED_WITH_SECONDARY_SOURCE` at best |
| 7 | Hosting type | `native-video` vs embed |

Classification map:

- 1–2 fail → `BROKEN` (connection) or `EXPIRED` (404/410 permanent)
- 3–4 fail → `BROKEN`
- 5 mismatch → `WRONG_CONTENT`
- 6 unprovable → `UNVERIFIED` (never silently upgraded to `WORKING`)
- 7 embed → `EMBED_ONLY`
- no record → `NO_SOURCE`

**HTTP 200 is never sufficient.** A 200 with `text/html`, a consent page, or a
zero-length body is `BROKEN`. A `403` from a bot filter is `UNVERIFIED`, not a
retry loop.

## Politeness

- `max_concurrency` default 2, per-host token bucket (default 1 req / 2 s)
- `HEAD`/`Range` probes only; never download a full file
- exponential backoff on 429/5xx: 2 s, 8 s, 30 s, then give up
- a host that returns 429 twice in a scan is parked for the rest of that scan
- `User-Agent` identifies the tool honestly; no UA spoofing

## Non-goals (hard)

- No DRM, Cloudflare, `X-Frame-Options` or CSP circumvention.
- No discovery of undocumented endpoints.
- No URL construction from patterns and calling it "found".
- No writing to `public/`, `main`, or production from Termux.
- No unattended mutations until playback is proven and the owner approves.

## Open design question

Content identity (stage 6) is the honest weak point: with a bare MP4 the tool can
prove *a video plays* but not *it is the right film*. Options: (a) accept
`UNVERIFIED` identity permanently for native files, (b) add a per-source SHA-256
recorded once on first verified import so later scans detect silent replacement
of the file at the same URL, (c) add optional ffprobe metadata comparison.
(b) is cheap and strong; it is the recommended next increment.
