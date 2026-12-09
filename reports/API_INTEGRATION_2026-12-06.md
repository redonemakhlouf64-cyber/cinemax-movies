# API integration record — 2026-12-06

## Scope

Research from the connected `apis-io` catalog, followed by two additions that use providers already present in CINEMAX. No new runtime dependency was added, no hosting migration was made, and no deployment was performed.

## Added

- `scripts/tmdb-enrich.mjs` — documented TMDB `/videos` and `/watch/providers` endpoints, server-side only.
- `scripts/enrich-anilist-trailers.mjs` — documented AniList `Page.media(id_in:)` + `Media.trailer`, keyless.
- `public/data/providers/anilist-trailers.json` — 1,443 validated YouTube trailer ids.
- `public/data/providers/tmdb-enrichment.json` — empty scaffold until a TMDB credential runs the job.
- `src/services/providers/title-extras.ts` — validated loaders, region selection, URL allowlists.
- `TitleDetails` trailer button and “Where to watch” card with JustWatch attribution.
- Unit tests for TMDB endpoint paths, official-trailer selection, watch-link allowlisting, provider normalisation, and AniList trailer data shape.
- Scheduled refresh hooks in `sync.yml` and `tmdb-sync.yml`.

## Safety properties

- TMDB credentials are never read from `VITE_*`, written to public JSON, or included in reports.
- Watch links are limited to HTTPS `themoviedb.org` / `justwatch.com` hosts returned by TMDB. No provider deep links are constructed.
- Trailers are limited to 11-character YouTube ids. TMDB trailers must be official; AniList trailers are labelled as trailers, not official.
- Availability is not playback. The card never claims that a provider will play the title in the visitor's territory.
- Missing or malformed data hides the feature; nothing is fabricated.

## Verification

- `npm run typecheck` — pass.
- `npm run test:providers:unit` — 59/59 pass.
- `npm run lint` — 0 errors, 7 pre-existing warnings.
- `npm run build` — pass.
- AniList refresh — 37/37 batches, 1,443 records, 0 failures.
- TMDB id resolution — ran live with the owner-supplied v3 key: 10/10 batch records resolved, 18/18 published mappings verified exact. TMDB enrichment itself was not rerun in this batch; see `reports/TMDB_NEXSTREAM_EXECUTION.md`.

## Follow-up

- `NEXSTREAM_API_KEY` and `TMDB_API_KEY` are present as repository secrets. `TMDB_API_READ_ACCESS_TOKEN` is optional; if present alongside the supplied v3 key, the v3 key is preferred.
- Run **Resolve TMDB ids** then **TMDB enrichment**; review `reports/TMDB_ID_VERIFICATION.md` and `reports/TMDB_ENRICHMENT.md`.
- The live NexStream audit is blocked downstream by `embedmaster.link` returning 403 with `X-Frame-Options: sameorigin`; see `reports/NEXSTREAM_AUDIT.md`.
- GitHub and Supabase authentication remain separate blockers.
- Review terms again before any commercial launch, especially TMDB commercial use and JustWatch attribution.
