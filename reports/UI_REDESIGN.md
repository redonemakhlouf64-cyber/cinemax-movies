# CINEMAX UI/UX redesign

Branch: `agent4/ui-redesign`  
Base: `agent4/tmdb-nexstream-integration` (`ee85f5f`)  
Reference URL: **not supplied**; this pass follows the black/blue direction in the brief and the existing catalogue identity.

## Direction

The redesign keeps the editorial, evidence-led character of CINEMAX and moves the visual system from warm gold to a cinematic black/blue identity:

| Token | Value |
| --- | --- |
| Background | `#05070d` with blue radial atmosphere |
| Primary blue | `#1677ff` |
| Electric blue | `#2998ff` |
| Soft blue | `#65b7ff` |
| Primary text | `#f5f7fc` |
| Secondary text | `#a7b3c7` |
| Surface | `#101827` |
| Border blue | `rgba(101, 183, 255, 0.14–0.28)` |
| Display type | Cormorant Garamond |
| UI / Arabic type | Inter Variable / Noto Kufi Arabic |

## What changed

- Added a reusable `BrandMark` component and used it in the header and footer.
- Rebuilt the header as a glass surface with a pill navigation, an active blue pill, a rounded search field, and a clear “Watch now” action.
- Reworked the hero: stronger blue atmosphere, deeper image veils, a glass slide selector, and a more deliberate action hierarchy.
- Moved poster cards to rounded blue-tinted frames with a stronger hover lift, electric-blue rating pills, outlined ranked numbers, and clearer watchable badges.
- Turned the homepage stats, editorial spotlight, and newsletter into layered glass cards instead of flat bands.
- Brought Browse, Search, Title, Watch, Player, People, Person, About, and Watchlist onto the same blue surface, border, focus, and shadow system.
- Added a reusable, centered design-token block for colour, gradients, focus rings, radii, spacing, and motion.
- Preserved all existing React, Vite, routing, catalogue, TMDB, NexStream, AniList, auth, moderation, and player behaviour.
- Preserved Arabic RTL. Homepage desktop and mobile RTL were checked with `documentElement.scrollWidth - clientWidth === 0`.

## Before / after screenshots

All files are under `reports/ui-redesign/`.

| View | Before | After |
| --- | --- | --- |
| Homepage desktop | `before/home-desktop.png` | `after/home-desktop.png` |
| Browse desktop | `before/browse-desktop.png` | `after/browse-desktop.png` |
| Search overlay | `before/search-desktop.png` | `after/search-desktop.png` |
| Movie detail | `before/title-desktop.png` | `after/title-desktop.png` |
| TV detail / episodes | `before/series-episodes-desktop.png` | `after/series-episodes-desktop.png` |
| Player | `before/player-subtitles-desktop.png` | `after/player-subtitles-desktop.png` |
| Mobile homepage | `before/home-mobile.png` | `after/home-mobile.png` |
| Mobile movie detail | `before/title-mobile.png` | `after/title-mobile.png` |
| Arabic desktop | — | `after/home-desktop-ar.png` |
| Arabic mobile | — | `after/home-mobile-ar.png` |

The before set was captured from the pre-redesign integration build. The after set was captured from the rebuilt redesign branch after fonts and poster images finished loading where possible.

## Verification

Run against the redesign branch:

- `npm run build` — passed.
- `npm run typecheck` — passed.
- `npm run lint` — 0 errors, 7 pre-existing `react-refresh/only-export-components` warnings.
- `npm run test:site` — **53/53 checks passed**.
- `npm run test:providers:unit` — **58/58 passed**.
- `npm run test:policy` — **42 passed, 0 failed**.
- `npm run data:validate` — **PASS**, 0 errors, 1 expected warning (620 withheld anime REVIEW, 544 rejected).
- Arabic RTL checks — desktop and mobile both report `dir=rtl`, `lang=ar`, horizontal overflow `0px`.

## Boundaries

- No merge and no deployment.
- No TMDB, NexStream, or AniList integration code was replaced.
- The reference website URL is still outstanding. If the owner supplies it, the next pass should calibrate composition and motion against that reference without changing the data or playback contracts.
