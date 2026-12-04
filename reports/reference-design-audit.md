# Reference design audit — IMDb inspiration, CINEMAX identity

Generated: 2026-12-04T15:07:59.614Z

## Scope and method

This is a **visual and interaction reference audit**, not a copy exercise. CINEMAX uses an original name, wordmark, palette, typography, components and data. IMDb trademarks, logos, icons, source code, proprietary imagery and database contents are not used.

The audit was run with Playwright against a local production build and the public reference URL using an ordinary headless Chromium session at 1440×900. It did not authenticate, solve challenges, or bypass access controls. Measurements are runtime observations, not reverse-engineered source.

- CINEMAX build: `http://127.0.0.1:4176/cinemax-movies/`
- Reference: `https://www.imdb.com/`
- Screenshots: `reports/screenshots/`

## Reference access result

**Not accessible for observation.** HTTP 403

## Reference access

The live reference could not be audited in this environment.

- URL: https://www.imdb.com/
- HTTP status: 403
- Page title: 403 Forbidden
- Reason: HTTP 403
- Evidence: `reports/screenshots/reference-imdb-blocked.png`

This audit did **not** attempt to bypass anti-bot verification, log in, solve a challenge, or access paywalled content. No claims are made about the current live layout beyond the recorded response.


## Design principles carried into CINEMAX

The following are general, non-proprietary interaction patterns visible in entertainment catalogues, applied with CINEMAX's own visual language:

1. **Two-tier, search-first header.** A compact brand/search row above a dense catalogue nav reduces the number of clicks to a category while keeping search globally available.
2. **Poster-forward density.** Cards preserve a strict 2:3 ratio, title/year/genre metadata and a hover state. The grid is denser than an editorial magazine but still leaves breathing room.
3. **Rank and rating as secondary signals.** Ratings sit in a small badge rather than dominating the artwork. Ranked sections use a large numeral outside the reading flow.
4. **Editorial restraint.** CINEMAX keeps Cormorant Garamond display type, muted gold `#D6B77A`, near-black surfaces and low-contrast borders. It does not reproduce IMDb's yellow, typography, iconography or layout.
5. **Honest ratings.** No reference score is scraped or represented as a CINEMAX community score. Third-party ratings remain labelled by source; local ratings are explicitly device-only.
6. **Accessible navigation.** The same categories are available in the desktop nav and the mobile panel; search has a keyboard shortcut and a labelled dialog.

## CINEMAX measurements

| Metric | Value |
| --- | --- |
| Hero heading | Talk to Me |
| Body background | `rgb(8, 10, 15)` |
| Body text | `rgb(245, 243, 238)` |
| Header height | 113 px |
| Nav labels captured | 9 |
| Poster/title links in DOM | 181 |
| First card width | 206 px |
| Horizontal overflow at 1440 px | no |

## Changes made after this audit

- Rebuilt the header into a search-first top row plus a dense catalogue nav row.
- Added Animation, Documentaries, Top Rated and Watchlist entry points; added a local account panel that states there is no account backend.
- Reordered the homepage around twelve real catalogue sections: trending films, popular TV, highest-rated films and series, animation, approved anime, international drama, recent, upcoming/new, genres, people and editorial recommendations.
- Added device-local watchlist controls on every poster and detail page.
- Added a 1–10 local rating and review panel with an explicit statement that community ratings are not simulated.
- Fixed title/person packed-data routing so all 512 packs resolve.
- Repaired cast, director and writer enrichment (loose Python-style credits JSON) and published 20,000 people from 82,245 discovered credits.
- Fixed lazy image opacity handling so backdrops and posters settle to visible after late load events.
- Segmented search into letter shards so the search dialog no longer downloads the full 40k-title index.

## Limitations and honest notes

- Because the reference was not reachable, this audit does not claim to reproduce undisclosed current IMDb details. The implemented patterns are general catalogue conventions and the CINEMAX visual system.
- No anti-bot, login, challenge or paywall circumvention was attempted.
- Screenshots are for design review only and are not shipped as site assets.
- IMDb is a trademark of IMDb.com, Inc. CINEMAX is not affiliated with or endorsed by IMDb.
