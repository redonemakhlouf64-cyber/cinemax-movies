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

Splits `home.json` and `people/index.json` into independent requests so the hero
paints as soon as the home payload arrives. Local gates pass. Deployment and a
fresh live verification are pending at the time of this entry.

## Verification checklist after the next deployment

- [x] Pages run `47569744188` completed successfully.
- [x] Homepage HTTP 200 and title correct.
- [ ] Homepage hero renders within the 30 s live gate (pending hero split).
- [ ] `/browse`, `/title/:id`, `/watch/:id`, `/person/:id`, `/watchlist` load.
- [ ] A verified player still plays and captions still render.
- [ ] Mobile 390×844 has no horizontal overflow.
- [ ] No console errors or failed app/data requests.
- [ ] `npm run verify:live` passes or its remaining failure is documented.
