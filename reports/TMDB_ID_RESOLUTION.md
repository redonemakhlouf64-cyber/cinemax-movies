# TMDB id resolution

Generated: 2026-12-06T13:22:56.208Z

- Candidate movie/TV/anime records scanned this run: 10
- Newly resolved: 10
- Reused from cache: 0
- Strictly unmatched: 0
- Ambiguous: 0
- Failed requests: 0
- Total mapped titles now published: 18

## Method

Movies whose provenance is the TMDB snapshot already store their TMDB id in `sourceId`; this job verifies each sampled movie through `/movie/{id}` (and only falls back to IMDb `/find` or an exact search when needed). TV and anime records from TVmaze/AniList do not store a TMDB id, so this job resolves them through the official TMDB `/find` endpoint using the recorded IMDb id and then the TV search endpoint. A result is accepted only when the normalized title and release year match within the existing one-year release-date tolerance. No unresolved title is guessed.

## Unresolved samples

- None in this run.

## Security

No credential is written to this report, the public JSON, or the browser bundle. The job uses `TMDB_API_READ_ACCESS_TOKEN` or `TMDB_API_KEY` from the workflow secret.
