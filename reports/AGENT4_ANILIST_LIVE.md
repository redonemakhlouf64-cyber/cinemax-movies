# Agent 4 — AniList live integration checks

- Generated: 2026-12-06T12:21:02.539Z
- Endpoint: `https://graphql.anilist.co` (public read, no credential)
- Result: **10/10 passed**

| Check | Result | Detail |
| --- | --- | --- |
| GraphQL connectivity without any credential | PASS | HTTP 200, no token supplied |
| movie-analogue: anime search returns real results | PASS | 4 results, top hit id=1 |
| title matching resolves a real record without guessing | PASS | id=1 confidence=EXACT score=1 |
| a real year mismatch is rejected rather than force-matched | PASS | 1999 vs 1998 -> YEAR_ADJUSTED (0.9); 2005 vs 1998 -> NO_MATCH |
| episode metadata and episode identity agree with the published count | PASS | count=26 format=TV ep26=VERIFIED ep27=OUT_OF_RANGE |
| relations are typed, so a manga adaptation is never an anime | PASS | 5 relations, 2 typed MANGA |
| characters and staff carry real credits | PASS | 25 characters (25 with voice actor), 25 staff |
| streaming display titles are kept apart from the episode count | PASS | 26 display titles, count still 26 |
| an invalid id is rejected instead of fabricating a record | PASS | id 999999999 -> AniListApiError, no data returned |
| adult-flagged titles are surfaced, never silently treated as safe | PASS | id=1 isAdult=false; absent flag defaults to true |

These are live API results, not fixtures. A pass proves the request was
accepted and the payload parsed; it does not prove any playback right.
