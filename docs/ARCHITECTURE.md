# Architecture

## Runtime

- React 18 + TypeScript SPA built with Vite.
- React Router routes: home, browse, legacy type routes, title, person, people, watchlist, watch, about, 404.
- Lazy-loaded pages; shared layout with fixed two-tier navigation.
- English/Arabic language context with document `dir` switching.
- Search, watchlist/favourites, streaming, playback and local-rating contexts.
- Streaming and episode details are documented in `docs/STREAMING.md`.

## Data loading

Generated JSON lives under `public/data/`. `src/services/data.ts` provides:

- `getManifest`, `getHome`, `getBrowseIndex`
- `getTitle(id)` and `getPerson(id)` via the same FNV-1a `% 512` pack function used by the importer
- search shard manifests and shard fetches
- in-memory request caching with failed-request eviction
- normalisation and ranked search helpers

No runtime API calls are made for catalogue data. Images are remote references.

## Search and filters

- Global search dialog opens with `/`, `Ctrl/Cmd+K`, the header search control or the mobile search button.
- Search loads only the letter shards required by the query words (title words, original-title words and release-year initials).
- Browse loads a compact type index, then filters and sorts client-side with debounced text input and URL-synchronised state.
- Filter state is shareable through query parameters: `q`, `type`, `genre`, `language`, `country`, `year`, `decade`, `rating`, `sort`, `page`.

## Rendering and resilience

- `ErrorBoundary` catches runtime failures.
- Route-level loading and error states.
- `SmartImage` handles remote failures, placeholders, source-set widths and late load events.
- Missing fields are omitted rather than fabricated.
- Deep links are restored after GitHub Pages' `404.html` redirect.

## Authentication and user data

- `AuthProvider` restores a real Supabase session (PKCE, persisted) and exposes the authenticated user to the app.
- Google OAuth is started with `supabase.auth.signInWithOAuth`; the browser returns to `/auth/callback`, which is preserved through the GitHub Pages `404.html` deep-link handler.
- Browsing and title pages never require a session. Verified internal playback can be gated behind sign-in with `VITE_REQUIRE_AUTH_FOR_PLAYBACK`.
- Watchlists, favourites, ratings/reviews, playback progress and preferences are stored in Supabase tables with owner-only RLS. Anonymous use keeps the local adapters and merges into the account on first sign-in.
- The browser only receives the public Supabase URL and anon/publishable key. Server-only keys are rejected by `src/services/auth/config.ts` and `scripts/scan-secrets.mjs`.
- No synthetic community numbers are rendered; personal ratings remain private.

## Testing

- `scripts/validate-data.mjs`: data, source, subtitle, episode and moderation checks.
- `scripts/validate-site.mjs`: production-preview browser checks, real internal playback, subtitles, episode UI, mobile/landscape and screenshots.
- `scripts/import-streaming.mjs`: HTTP range-request verification for every internal source.
- `scripts/reference-audit.mjs`: anonymous reference observation, no access-control bypass.
- Reports are committed under `reports/`.
