# TMDB enrichment

Generated: 2026-12-06T13:02:01.043Z

**Status: not run**

- Mapped titles considered: 0
- Records with an official YouTube trailer: 0
- Records with regional watch-provider data: 0
- Failed requests: 0
- Regions requested: US, GB, EG, SA, AE
- Method: No TMDB credential was present. Existing published enrichment was preserved.

## Rights and attribution

This product uses the TMDB API but is not endorsed or certified by TMDB.

Streaming availability data is powered by JustWatch and supplied through TMDB.

TMDB watch-provider responses are not full deep links. CINEMAX only publishes the TMDB watch-page link returned by the API, never a constructed provider URL. Provider names and logos are shown as availability signals, not as proof of a licence, stream quality, language, or territory entitlement.

## Unresolved samples

- None in this run.

## Security

No TMDB credential is written to this report, the public JSON, or the browser bundle. The job reads `TMDB_API_READ_ACCESS_TOKEN` or `TMDB_API_KEY` from the process environment and sends it only to `api.themoviedb.org`.
