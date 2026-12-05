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
| `47523775259` | `e3b556a` — expand catalogue to 87,227 | success | 2026-12-05 13:12 UTC |
| `47429956061` | `f0706e8` — internal streaming platform | success | 2026-12-04 21:34 UTC |
| `47368239565` | `af2d308` — deployment verification | success | 2026-12-04 15:45 UTC |
| `47366786092` | `43827b7` — producer credits | success | 2026-12-04 15:37 UTC |
| `47363787162` | `7f0763a` — enable GitHub Pages | success | 2026-12-04 15:20 UTC |

## This branch

No deployment yet. The branch must pass the local gates, be pushed, pass the
GitHub Actions build, merge to `main`, and then be verified against the live
URL. A green Pages workflow is not proof of production correctness; the live
site must be opened and tested.

## Verification checklist after deployment

- [ ] Pages run completes successfully.
- [ ] Homepage HTTP 200 and title correct.
- [ ] Homepage hero renders; measured improvement is visible.
- [ ] `/browse`, `/title/:id`, `/watch/:id`, `/person/:id`, `/watchlist` load.
- [ ] A verified player still plays and captions still render.
- [ ] Mobile 390×844 has no horizontal overflow.
- [ ] No console errors or failed app/data requests.
- [ ] `npm run verify:live` passes or its remaining failure is documented.
