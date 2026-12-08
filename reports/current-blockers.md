# CINEMAX — current blockers

Updated: 2026-12-08 · commit inspected: `3eb102e` · live site verified

## Verified baseline (this cycle)

| Gate | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | pass, 0 errors, 6 `react-refresh` warnings |
| `npm run test:providers:unit` | 62/62 pass |
| `npm run data:validate` | pass |
| `npm run test:policy` | 42/42 pass |
| `npm run build` | pass, 87,227 titles, 20,000 people, 4 sitemaps |
| live site | HTTP 200, deploy run `48055524430` success |

STAR 01 read-only scan: **26/26 registered sources WORKING**.

## Open

### B-001 — scheduled "Sync CINEMAX data" failing
Run `47852723831` (2026-12-07 15:19Z) failed. The failing step is not visible in
the failed-log excerpt; needs the full job log before any fix.
**Unblocks when:** root cause identified from the full log.

### B-002 — 30 MB browse payload
`public/data/browse` is 60 MB; `all.json` alone ~30 MB. First paint is fixed but
filtering still waits on the full payload.
**Unblocks when:** the import pipeline emits a small first-page index plus
on-demand shards, with before/after measurements.

### B-004 — no verified HD/2K/4K source
All 26 sources are SD (`standard` 18, `high` 8). No 1080p+ claim may be shown.
**Unblocks when:** a rights-cleared source with measured renditions plays in
Chromium.

### B-005 — subtitle coverage
Only the Sintel tracks. No licensed subtitle provider configured.
**Unblocks when:** a licensed provider or reviewed local generation exists.

### B-006 — source identity is unprovable
A bare MP4 proves "a video plays", not "it is the right film". STAR 01 records
`VERIFIED_WITH_SECONDARY_SOURCE` and must never claim more.
**Unblocks when:** a per-source SHA-256 is recorded on verified import so silent
file replacement at the same URL becomes detectable.

### B-007 — STAR 01 activation gate (closed by design)
`repair` refuses unless the playback pilot has produced real evidence
(`readyState >= 2`, `currentTime > 0`, correct title) and the owner approves.
**Do not open** to unblock anything else.

## Standing rules

- Google sign-in stays removed (`3eb102e`).
- No DRM, Cloudflare, CSP or `X-Frame-Options` circumvention.
- No quality claim without a measured rendition.
- No video URL is "working" because it returns 200.
