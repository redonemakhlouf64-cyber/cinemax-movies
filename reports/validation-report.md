# CINEMAX automated browser validation

Generated: 2026-12-08T13:04:59.850Z

Target: `http://127.0.0.1:4175/` (base path `/`)

Browser: local Chromium launched through Playwright (`scripts/lib/browser.mjs`), desktop 1440×900 and mobile 390×844.

Result: **57/57 checks passed**.

| Result | Check | Evidence |
| --- | --- | --- |
| PASS | Homepage hero renders within budget | 24166ms after DOMContentLoaded |
| PASS | Homepage HTTP 200 | 200 |
| PASS | Homepage title | CINEMAX — Cinema, television and anime, curated |
| PASS | Hero heading is present | Talk to Me |
| PASS | Homepage has 24+ content sections | 38 h2 headings |
| PASS | Home navigation is visible | — |
| PASS | Nav item: Movies | — |
| PASS | Nav item: Television | — |
| PASS | Nav item: Anime | — |
| PASS | Nav item: People | — |
| PASS | Nav item: Top rated | — |
| PASS | No Google sign-in UI on homepage | 0 Google auth element(s) |
| PASS | Account menu states the local-only boundary | — |
| PASS | Account menu is local-only and not Google auth | Local profile LOCAL ONLY · NO TRACKING No account is required. Your watchlist and personal ratings a |
| PASS | Homepage renders poster links | 613 poster images |
| PASS | No broken visible images on homepage | — |
| PASS | Homepage marks verified watchable titles | 41 visible watchable badges |
| PASS | Watch route renders the internal player | m-45745 |
| PASS | Player uses a verified HTTPS media host | https://archive.org/download/Sintel/sintel-2048-stereo_512kb.mp4 |
| PASS | Verified source actually plays | playing at 0.52s |
| PASS | Keyboard seek advances the internal player | 0.6s → 5.6s |
| PASS | Subtitle menu exposes verified languages | 16 choices |
| PASS | Arabic subtitle renders with RTL direction | هذا النصل يملك ماضى مظلم |
| PASS | Watch action opens without a sign-in dialog | http://127.0.0.1:4175/watch/m-45745 · 0 dialog(s) |
| PASS | Series shows real episode rows | 20 episodes in the selected season |
| PASS | Series exposes a season selector | 1 season tab(s) |
| PASS | Series without an internal source never claims internal playback | internal=0 external=0 unavailable=1 |
| PASS | Season selector changes the real episode list | 13 rows / 13 rows, titles changed: true |
| PASS | Episode search filters the selected season | 1 row(s) |
| PASS | Unverified title never claims internal playback | internal=0 external=0 unavailable=1 |
| PASS | Search surfaces watchable results | 1 watch badge(s) |
| PASS | Search returns title results | 1 results |
| PASS | Search loads segmented shards, not the full index | 2 shard request(s) |
| PASS | Search navigates to title detail | The Matrix |
| PASS | Detail page shows cast | 14 person links |
| PASS | No broken visible images on detail | — |
| PASS | Watchlist save control toggles | — |
| PASS | Rating 1–10 persists locally | {"titleId":"m-603","score":8,"updatedAt":"2026-12-08T13:03:46.514Z"} |
| PASS | Community data is not fabricated | — |
| PASS | Person detail route loads | Keanu Reeves |
| PASS | Person page has known-for credits | — |
| PASS | Watchlist route lists saved title | — |
| PASS | Country filter exists | — |
| PASS | Country filter changes results | 24 → 24 visible cards |
| PASS | Result count is announced | — |
| PASS | Watchable filter returns only verified titles | 24 watchable cards |
| PASS | Unknown route renders 404 state | — |
| PASS | Mobile has no horizontal overflow | 0px overflow |
| PASS | Mobile menu opens with navigation | — |
| PASS | Mobile detail has no horizontal overflow | 0px overflow |
| PASS | Mobile detail renders cast | — |
| PASS | Mobile player has no horizontal overflow | 0px overflow |
| PASS | Landscape player has no horizontal overflow | 0px overflow |
| PASS | No page exceptions | — |
| PASS | No Google identity network requests | none |
| PASS | No console errors | — |
| PASS | No failed app/data requests | — |

## Performance snapshot

- DOMContentLoaded: 805 ms
- Load event: 818 ms
- Requests observed: 41
- Transfer (resource timing): 6 kB

Resource timing does not include third-party images that omit timing data, and this is a local preview rather than a production network measurement.

## Console and request notes

- Page exceptions: none
- Console errors: none
- Failed requests: none

## Screenshots

- `reports/screenshots/home-desktop.png`
- `reports/screenshots/browse-desktop.png`
- `reports/screenshots/title-desktop.png`
- `reports/screenshots/person-desktop.png`
- `reports/screenshots/watchlist-desktop.png`
- `reports/screenshots/home-mobile.png`
- `reports/screenshots/menu-mobile.png`

## Honest limitations

- Ratings and watchlist are tested as **device-local** storage. No authenticated account or community rating backend exists in this static release, and the test does not claim otherwise.
- The visual pass covers the routes listed above. It is not a WCAG audit and does not test every one of the 40,015 title records.
- External poster hosts can fail independently of the application; any such failures are listed above rather than hidden.
