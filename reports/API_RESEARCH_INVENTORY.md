# CINEMAX API research inventory

Date: 2026-12-06

Source: the connected `apis-io` MCP catalog. This is a discovery index, not a warranty of authorization, uptime, licensing, or commercial suitability. Every entry below is checked against the provider's own documentation or the catalog's provider/plans/terms records before adoption. Prices, rate limits, and terms can change.

## Decision summary

| Provider | Coverage | Access / auth | Cost and terms (as recorded) | Decision |
| --- | --- | --- | --- | --- |
| **TMDB** (existing) | Movies, TV, people, companies, images, videos, watch providers | Server-side API key or v4 bearer token | Free for non-commercial use; commercial use requires a separate written agreement. Soft rate ceiling around 40 req/s. Attribution required. Watch-provider data is powered by JustWatch and requires JustWatch attribution. | **Keep and extend.** Already the catalogue's movie/TV metadata source. Add official trailers and regional watch availability through documented `/videos` and `/watch/providers` endpoints. No new provider dependency. |
| **AniList** (existing) | Anime/manga, characters, staff, studios, airing schedule, trailers | Public GraphQL reads; OAuth only for user mutations | Free public API under AniList terms; attribution required. Trailer field is documented but has no `official` flag. | **Keep and extend.** Surface the documented `Media.trailer` field for anime. Do not call it an official trailer. No key or new dependency. |
| **TVmaze** (existing data source) | TV shows, episodes, cast, schedules | Public API needs no key; premium user API is separate | Community data, published under CC BY-SA 4.0 according to the provider profile. Attribution required. | **Keep as a catalogue source.** No new runtime integration; it would duplicate TMDB/anime data and add a second episode model. |
| **Watchmode** | Streaming availability | Catalog profile does not expose a verified plan or auth descriptor | Pricing/terms not verified in the catalog. | **Do not adopt.** TMDB watch providers already covers the same need with known attribution terms. |
| **OpenSubtitles** | Subtitle files and language metadata | Catalog profile is minimal; no verified terms artifact | Licensing and provenance are unclear in the catalog, and the service has a documented piracy-litigation history. | **Do not adopt.** Existing verified subtitle tracks remain the only subtitle source. |
| **Fabric Origin** | Movie/TV/game/celebrity metadata, images, trailers, TV listings, ratings, streaming insights | Enterprise API with documented OpenAPI and OAuth/MCP surfaces | Commercial, negotiated; prices not published. | **Do not adopt now.** Strong but redundant with TMDB for this site, and commercial licensing is not available for a static non-commercial release. |
| **Gracenote** | TV/video/music/sports metadata, schedules, IDs | Sales-led, contract-specific | No public prices or self-serve plans. Numeric rate limits are per contract. | **Do not adopt.** Enterprise licensing is disproportionate to the current architecture. |
| **Trakt** | Movie/TV metadata, ratings, lists, scrobbling | OAuth 2.0; free and VIP plans | Free tier plus paid VIP; terms require review for redistribution. | **Do not adopt.** Adds social tracking and OAuth without a measurable benefit over TMDB metadata. |
| **OMDb** | Movie/TV metadata, IMDb/Rotten Tomatoes/Metacritic ratings, posters | Free API key | Free tier with attribution and usage limits. | **Do not adopt.** Ratings are already carried from the catalogue's recorded sources; mixing another ratings authority would weaken provenance. |
| **IMDb-API / TV-API** | Aggregated IMDb/TMDB/Wikipedia/Rotten Tomatoes metadata | Self-serve key | Community service, explicitly not an official IMDb product; terms and data provenance are not suitable for a verified catalogue. | **Do not adopt.** It is a scraper-style aggregator, not an official source. |
| **Jikan / Kitsu / MyAnimeList** | Anime metadata | Public or OAuth depending on provider | Jikan is explicitly an unofficial MyAnimeList API; Kitsu/MAL add duplicate anime models. | **Do not adopt.** AniList already supplies the anime model with attribution. |
| **Letterboxd** | Film social data, reviews, lists | OAuth 2.0, application approval | Request-only access; no self-serve production terms recorded. | **Do not adopt.** Social features are outside the current catalogue scope. |

## Implemented additions

1. **TMDB official trailers and watch availability** (`scripts/tmdb-enrich.mjs`)
   - Uses documented `GET /3/{movie|tv}/{id}/videos` and `GET /3/{movie|tv}/{id}/watch/providers`.
   - Publishes only official YouTube trailers (`site=YouTube`, `type=Trailer`, `official=true`).
   - Publishes provider availability by ISO region, with the TMDB watch-page link only. It never constructs a provider deep link.
   - Requires JustWatch and TMDB attribution in the generated file and the UI.
   - No credential is written to the browser, the JSON, or the report.

2. **AniList trailers** (`scripts/enrich-anilist-trailers.mjs`)
   - Uses the documented GraphQL `Page.media(id_in:, type: ANIME)` query and `Media.trailer`.
   - Publishes only valid YouTube ids. Other sites and missing trailers are omitted.
   - Labels the result as a trailer, not an official trailer, because AniList does not expose an official flag.
   - Committed dataset: 1,443 trailer records, 0 failed batches.

3. **UI**
   - Title pages show a safe external “Watch trailer” link when a verified key exists.
   - Title pages show a “Where to watch” card only when TMDB returns regional availability, with provider names/logos, the TMDB watch-page link, and JustWatch attribution.
   - Neither feature claims playback. Neither is used as a substitute for the internal player or the NexStream external player.

## Explicit non-goals

- No scraping, hidden stream extraction, DRM circumvention, or fabricated watch links.
- No private key in frontend code or in `VITE_*` variables.
- No migration away from React + Vite + TypeScript, GitHub Pages, or the existing catalogue/player architecture.
- No deployment or merge without release approval.

## Authentication and operating notes

- `TMDB_API_READ_ACCESS_TOKEN` (preferred) or `TMDB_API_KEY` is read only by server-side build/sync jobs.
- `TMDB_WATCH_REGIONS` defaults to `US,GB,EG,SA,AE`; the UI selects the visitor's region when it is present and falls back to the first available region.
- AniList reads need no credential. The trailer refresh runs in the scheduled data sync.
- GitHub and Supabase authentication blockers are tracked separately and are not resolved by API discovery.
