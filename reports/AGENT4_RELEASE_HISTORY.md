# AGENT 4 — release history

Updated: 2026-12-05

## Current baseline

| Item | Value |
| --- | --- |
| Production site | https://redonemakhlouf64-cyber.github.io/cinemax-movies/ |
| Default branch | `main` |
| Base commit on this branch | `e3b556a` |
| Base commit subject | `feat: expand catalogue to 87,227 titles under mandatory content policy v2.1` |
| Deployment workflow | `.github/workflows/deploy.yml` (GitHub Pages) |

## Recent deployments observed

| Run | Commit | Result | Time |
| --- | --- | --- | --- |
| `47620132823` | `dcf932e` — use compact index for verified browse (#3) | success | 2026-12-06 07:00 UTC |
| `47574018401` | `316cf23` — paint homepage hero without the people index (#2) | success | 2026-12-06 06:35 UTC |
| `47569744188` | `d85db22` — defer off-screen homepage section layout (#1) | success | 2026-12-05 21:12 UTC |
| `47523775259` | `e3b556a` — expand catalogue to 87,227 | success | 2026-12-05 13:12 UTC |
| `47429956061` | `f0706e8` — internal streaming platform | success | 2026-12-04 21:34 UTC |
| `47368239565` | `af2d308` — deployment verification | success | 2026-12-04 15:45 UTC |
| `47366786092` | `43827b7` — producer credits | success | 2026-12-04 15:37 UTC |
| `47363787162` | `7f0763a` — enable GitHub Pages | success | 2026-12-04 15:20 UTC |

## `agent4/first-paint`

Merged as `d85db22` through PR #1 and deployed by run `47569744188`. The live
HTML is `200` with title `CINEMAX — Cinema, television and anime, curated`, and
the deployed CSS contains `content-visibility:auto;contain-intrinsic-size:auto
900px`.

The stock `npm run verify:live` did **not** pass: on this Android/network the
live h1 took 53.5 s, beyond the script’s 30 s wait. Debugging showed the hero was
waiting for the 2.7 MB people index. That finding created `agent4/hero-split`.

## `agent4/hero-split`

Merged as `316cf23` through PR #2 and deployed by run `47574018401`. Live h1
fell from 53.5 s to **9.94 s**. The stock live verification reached 19/23:
homepage, hero, detail, playback, subtitles, series, mobile and media-host checks
passed. The remaining failures were the 30 MB browse payload and the expected
SPA-fallback 404s.

## `agent4/watchable-index`

Merged as `dcf932e` through PR #3 and deployed by run `47620132823`. Adds
`browse/watchable.json` (10 KB, 26 entries) and selects it whenever the verified
or public-domain filter is active. Local proof: the watchable view requested
only `watchable.json` and painted its first card in 4,021 ms with 48 title links
and 24 watchable badges. Live proof: the watchable filter returned 48 links and
24 badges. General catalogue browse still downloads `browse/all.json`.

## Final live verification (`dcf932e`)

**21/23 checks passed.** Homepage, hero, sections, badges, posters, watchable
browse, detail, real playback (1.62 s), 16 subtitle languages, Arabic RTL cue,
series rows, mobile, landscape, page exceptions and media host all pass.

The two failures are the expected GitHub Pages SPA fallback `404` responses for
`/browse`, `/title/*` and `/watch/*` being counted by the console/failed-request
checks. Every route rendered. This is F-001 in issue #4; fix it with a
route-render-aware check rather than blanket suppression.

## Verification checklist

- [x] Pages runs `47569744188`, `47574018401` and `47620132823` succeeded.
- [x] Homepage HTTP 200 and title correct.
- [x] Homepage hero renders within the 30 s live gate (9.94 s after `316cf23`).
- [x] `/browse?watchable=1`, `/title/:id`, `/watch/:id`, `/person/:id` and
      `/watchlist` load live.
- [x] A verified player still plays and captions still render live.
- [x] Mobile 390×844 has no horizontal overflow live.
- [ ] Console/failed-request checks pass fully; the remaining failures are the
      expected SPA 404s tracked as F-001.
