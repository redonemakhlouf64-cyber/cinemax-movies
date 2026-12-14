# TMDB enrichment

Generated: 2026-12-14T22:46:22.032Z

**Status: completed**

- Mapped titles considered: 250
- Records with an official YouTube trailer: 209
- Records with regional watch-provider data: 236
- Failed requests: 0
- Regions requested: US, GB, EG, SA, AE
- Method: Server-side TMDB /videos (official YouTube trailers only) and /watch/providers (JustWatch-backed regional availability). Movies use the verified TMDB sourceId from the catalogue; TV/anime use the published id-resolution map. No provider deep links are constructed.

## Rights and attribution

This product uses the TMDB API but is not endorsed or certified by TMDB.

Streaming availability data is powered by JustWatch and supplied through TMDB.

TMDB watch-provider responses are not full deep links. CINEMAX only publishes the TMDB watch-page link returned by the API, never a constructed provider URL. Provider names and logos are shown as availability signals, not as proof of a licence, stream quality, language, or territory entitlement.

## Unresolved samples

- `t-86` — Stalker: TMDB returned no official YouTube trailer or provider availability for the requested regions.
- `t-5544` — Hunting Season: TMDB returned no official YouTube trailer or provider availability for the requested regions.
- `a-99578` — Wotakoi: Love is Hard for Otaku: TMDB returned no official YouTube trailer or provider availability for the requested regions.
- `a-97980` — Re:CREATORS: TMDB returned no official YouTube trailer or provider availability for the requested regions.
- `a-21262` — Owarimonogatari: TMDB returned no official YouTube trailer or provider availability for the requested regions.

## Security

No TMDB credential is written to this report, the public JSON, or the browser bundle. The job reads `TMDB_API_READ_ACCESS_TOKEN` or `TMDB_API_KEY` from the process environment and sends it only to `api.themoviedb.org`.
