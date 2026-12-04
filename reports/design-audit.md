# Design and experience audit

Generated: 2026-12-04

## Direction

CINEMAX keeps a restrained cinema-editorial language rather than a generic
dashboard: near-black surfaces, warm ivory type, brass accents, large display
serif titles and hairline rules. The new streaming surfaces extend that
language instead of introducing a second design system.

The visible changes are:

- Hero retains the full-bleed still, wide editorial title and slide ledger, with
  an added verified watch action only for a playable title.
- The home page opens with a real “Available to watch inside CINEMAX” row, then
  Continue Watching and Recently Viewed when local state exists, followed by
  24+ generated catalogue rows.
- The statistics band now separates catalogue totals from the playable count,
  so 40,015 titles do not imply 40,015 playable titles.
- Title cards gain a small verified watch chip, not a large promotional badge.
- The title page adds a verified source card with provider, licence, recorded
  jurisdiction, subtitle-language count and a watch route.
- Unavailable titles and episodes use a quiet dashed lock treatment; they are
  not disguised as enabled buttons.
- Season tabs are compact pills; episode rows use a numbered ledger with real
  year/runtime/rating metadata and an explicit unavailable label.
- The player uses a dark cinema surface, brass timeline, transparent controls,
  large title-safe captions and a complete settings panel.
- Arabic switches the interface to RTL, uses Noto Kufi Arabic, and gives the
  Arabic subtitle track `dir="rtl"`.

## Interaction quality

- Keyboard shortcuts on the player: play/pause, seek, volume, mute, fullscreen,
  subtitles, close menus.
- Mobile: no horizontal overflow in portrait or landscape during automated
  checks; the player retains 16:9 and safe controls.
- Continue Watching exposes position/duration and a remove action.
- Watchlist and favourites are separate tabs with count labels.
- Episode search and season switching are independent state, not URL-breaking
  navigation.
- Empty/error states are explicit: no source, no subtitles, no episode metadata,
  no episode matches.

## Screenshot evidence

- `reports/screenshots/home-desktop.png` — hero and catalogue band.
- `reports/screenshots/home-mobile.png` — mobile home.
- `reports/screenshots/menu-mobile.png` — mobile navigation.
- `reports/screenshots/title-playable-desktop.png` — title with verified watch
  action and source card.
- `reports/screenshots/player-subtitles-desktop.png` — internal playback with
  Arabic RTL caption and player controls.
- `reports/screenshots/series-episodes-desktop.png` — season selector and real
  episode ledger.
- `reports/screenshots/browse-watchable-desktop.png` — watchable filter.
- `reports/screenshots/player-mobile.png` — mobile player.
- `reports/screenshots/player-landscape.png` — landscape player.
- `reports/screenshots/watchlist-desktop.png` — local lists.
- `reports/screenshots/search-desktop.png` — search overlay.

## Honest design limits

- Backdrops and posters are remote metadata image references. A blocked
  third-party image host degrades to the existing placeholder; no artwork is
  invented.
- The player is a single-file progressive video surface, not an adaptive
  streaming product.
- No account avatar, notifications or social surface is simulated.
