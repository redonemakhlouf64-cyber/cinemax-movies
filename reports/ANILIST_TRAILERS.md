# AniList trailers

Generated: 2026-12-06T12:42:56.483Z

- Anime records requested: 1836
- Batches completed: 37
- YouTube trailer records published: 1443
- Missing AniList records: 0
- Non-YouTube or invalid trailer ids skipped: 1
- Failed batches: 0

## Method

The job reads the published anime records, batches their AniList ids through the documented GraphQL `Page.media(id_in:, type: ANIME)` query, and stores only valid YouTube trailer ids. AniList does not provide an `official` flag on `MediaTrailer`, so CINEMAX labels these as trailers rather than official trailers. No trailer URL is constructed from a title name or guessed id.

## Unresolved samples

- None in this run.

## Terms

AniList data is used under the AniList API Terms of Use with attribution. The video itself remains hosted and controlled by YouTube.
