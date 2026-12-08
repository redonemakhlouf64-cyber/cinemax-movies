# CINEMAX UI/UX redesign

- **Branch:** `agent4/ui-redesign`
- **Pull request:** #9
- **Integrated base:** current `main` through `89b0a89`, including the PR #6 provider integration, PR #11 auth/watch-gate removal, and PR #13 STAR docs
- **Design commit:** `6d28bca`
- **Reference URL:** not supplied. This pass follows the owner-approved CINEMAX black/blue identity and does not claim pixel-level reference matching.

## Direction

The redesign keeps CINEMAX's editorial, evidence-led character and replaces the warm gold system with a cinematic black/blue identity:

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

- Added a reusable `BrandMark` component for the header and footer.
- Rebuilt the header as a glass surface with a pill navigation, active blue state, rounded search field, and a clear “Watch now” action.
- Reworked the hero with a stronger blue atmosphere, image veils, a glass slide selector, and a deliberate action hierarchy.
- Moved poster cards to rounded blue-tinted frames with stronger hover lift, electric-blue rating pills, outlined ranked numbers, and clearer watchable badges.
- Turned the homepage stats, editorial spotlight, and newsletter into layered glass cards.
- Brought Browse, Search, Title, Watch, Player, People, Person, About, Watchlist, and error surfaces onto the same blue surface, border, focus, and shadow system.
- Preserved all existing React, Vite, routing, catalogue, TMDB, NexStream, AniList, auth, moderation, and player behaviour.
- Added the same black/blue palette to the generated GitHub Pages `404.html` redirect shell.

## Final release polish

- Fixed RTL hero title alignment for Latin titles inside Arabic layouts.
- Fixed RTL alignment for movie/series and person headings.
- Enlarged the playback-source lock icon so it reads as an icon rather than a glyph.
- Hid the center play control while the verified source is still loading, preventing it from overlapping the loading status.
- Removed the browser default `<dd>` indent from player source metadata.
- Kept the Arabic hero copy, metadata, overview, and actions aligned to the right.
- Preloaded the next hero backdrop and switched slides only after it finished loading, preventing a dark hero or a previous film’s still from appearing under a new title.
- Reset auto-rotation on a manual slide choice so a slow-loading target image cannot be overridden by the timer.

## Before / after screenshots

All files are under `reports/ui-redesign/`.

| View | Before | After |
| --- | --- | --- |
| Homepage desktop | `before/home-desktop.png` | `after/home-desktop.png` |
| Browse desktop | `before/browse-desktop.png` | `after/browse-desktop.png` |
| Search overlay | `before/search-desktop.png` | `after/search-desktop.png` |
| Movie detail | `before/title-desktop.png` | `after/title-desktop.png` |
| TV detail | `before/series-episodes-desktop.png` | `after/series-episodes-desktop.png` |
| Player | `before/player-subtitles-desktop.png` | `after/player-subtitles-desktop.png` |
| Mobile homepage | `before/home-mobile.png` | `after/home-mobile.png` |
| Mobile movie detail | `before/title-mobile.png` | `after/title-mobile.png` |
| Arabic homepage desktop | — | `after/home-desktop-ar.png` |
| Arabic homepage mobile | — | `after/home-mobile-ar.png` |
| Arabic Browse | — | `after/browse-desktop-ar.png` |
| Arabic movie detail | — | `after/title-desktop-ar.png` |
| Arabic movie detail mobile | — | `after/title-mobile-ar.png` |
| Arabic person detail | — | `after/person-desktop-ar.png` |
| Mobile menu | — | `after/menu-mobile.png` |
| Landscape player | — | `after/player-landscape.png` |

The before set was captured from the pre-redesign integration build. The after set was captured from the rebuilt redesign branch after fonts and poster images settled where possible.

## Verification

Final integrated-branch results:

- `npm run build` — passed.
- `npm run typecheck` — passed.
- `npm run lint` — 0 errors, 6 pre-existing `react-refresh/only-export-components` warnings.
- `npm run test:site` — **57/57 checks passed** on the final integrated run, including no Google auth UI or network requests and sign-in-free watch access.
- `npm run test:providers:unit` — **62/62 passed**.
- `npm run test:policy` — **42 passed, 0 failed**.
- `npm run data:validate` — **PASS**, 0 errors, 1 expected warning.
- `npm run test:providers:unit` includes the repository secret scan; no provider key, TMDB token, or JWT was found.
- Production-base build (`BASE_PATH=/cinemax-movies/`) — asset URLs, 404 fallback, and direct links use `/cinemax-movies/`; a browser smoke test of 10 routes passed with no console errors and 0px horizontal overflow.
- The final browser suite and manual route checks covered home, Browse, Search, title, series, person, Watch, Watchlist, About, 404, mobile, and Arabic RTL with no horizontal overflow or page exceptions.
- Arabic RTL — `dir=rtl`, `lang=ar`, right-aligned hero/title/person headings, 0px horizontal overflow on desktop and mobile.

One earlier `test:site` run hit a transient `waitForSelector` timeout while opening the internal player; the immediate repeat passed, and the final full run passed 53/53. No assertion was relaxed.

### Data policy warning

The validator reports `620 REVIEW` and `544 REJECTED` anime records withheld. These records remain correctly excluded from public discovery, search, recommendations, and playback. The content-policy suite confirms that no non-SAFE title is published and that cached search shards reference no unpublished title. No record was promoted to SAFE to reduce the warning count.

### Security scan limitation

`npm audit --omit=dev` reports 2 vulnerabilities in `react-router@6.30.6` (1 moderate, 1 high). The available fix is a breaking upgrade to `react-router-dom@7.18.7`; no non-breaking patch exists. This release does not use SSR hydration or user-controlled `navigate`/`Link` redirect targets, so the reported SSR and open-redirect paths are not currently reachable in this static client application. The advisory remains a documented dependency limitation and is not introduced by the UI redesign.

## Boundaries

- No TMDB, NexStream, AniList, playback-verification, moderation, or content-policy rule was weakened.
- NexStream remains subject to its documented provider-side playback restriction; no unverified source is presented as playable.
- The reference website URL is still outstanding.
