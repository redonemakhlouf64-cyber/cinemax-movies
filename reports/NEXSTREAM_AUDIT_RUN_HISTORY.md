# NexStream audit run history

Recorded: 2026-12-06/07
Provider: `https://api.codespecters.com`
Key: supplied `nx_…` key, never written unredacted.

The provider was exercised repeatedly because the live site is not stable. This
file preserves the clean run and the transient failures rather than presenting a
later flaky retry as the only result.

## Clean 12-target run — 2026-12-06 13:55 UTC

Frame origin: `https://redonemakhlouf64-cyber.github.io/cinemax-movies/`

| Field | Result |
| --- | ---: |
| IDs resolved from the published map | 12/12 |
| URLs generated | 12/12 |
| HTTP 200 responses | 12/12 |
| Provider iframes loaded | 12/12 |
| Provider page titles matching the request | 12/12 |
| Videos observed | 0/12 |
| Correct video content confirmed | 0/12 |
| Rights status | `PERMISSION_UNKNOWN` |

Targets: 7 movies (Princess Mononoke, The Equalizer 2, Allied, Miller's Crossing,
Titanic, The Hitchhiker's Guide to the Galaxy, In the Mood for Love) and 5 TV
openers (Ties That Bind, George Lopez, Hunting Season, Game of Thrones, Stalker).

Even in this clean run, the provider shell embedded
`https://embedmaster.link/…`, which returned 403 /
`X-Frame-Options: sameorigin`. No `<video>` element existed. The shell loaded;
the video did not.

## 12-target retry — 2026-12-06 14:10 UTC

The same 12 targets produced 9/12 direct HTTP 200 responses, 8/12 loaded
provider frames, 5/12 matching provider titles, and 0/12 videos. The browser
recorded `net::ERR_CONNECTION_CLOSED`, `fetch failed`, and navigation timeouts.
The downstream `embedmaster.link` 403 / `X-Frame-Options` error remained the
common playback blocker where the shell did load.

## Final 12-target run — 2026-12-06 14:25 UTC

Frame origin: `https://redonemakhlouf64-cyber.github.io/cinemax-movies/`

| Field | Result |
| --- | ---: |
| IDs resolved from the published map | 12/12 |
| URLs generated | 12/12 |
| HTTP 200 responses | 12/12 |
| Provider iframes loaded | 12/12 |
| Provider page titles matching the request | 11/12 |
| Videos observed | 0/12 |
| Correct video content confirmed | 0/12 |
| Rights status | `PERMISSION_UNKNOWN` |

The Princess Mononoke shell stayed at "Resolving sources..." and did not expose
a matching title. The other 11 shells matched the requested movie or TV
episode. The inner `embedmaster.link` host still returned 403 /
`X-Frame-Options: sameorigin`, and no `<video>` element appeared.

## Latest 12-target retry — 2026-12-07 18:04 UTC

Frame origin: `https://redonemakhlouf64-cyber.github.io/cinemax-movies/`

| Field | Result |
| --- | ---: |
| IDs resolved from the published map | 12/12 |
| URLs generated | 12/12 |
| HTTP 200 responses | 11/12 |
| Provider iframes loaded | 10/12 |
| Provider page titles matching the request | 6/12 |
| Downstream player blocked | 6/12 |
| Videos observed | 0/12 |
| Correct video content confirmed | 0/12 |
| Rights status | `PERMISSION_UNKNOWN` |

Princess Mononoke and George Lopez did not load a frame. Six shells did not
expose a matching title. The provider stayed flaky; no video element appeared
in any target.

## 4-target retry — 2026-12-07 17:41 UTC

Frame origin: GitHub Pages `robots.txt`.

- IDs/URLs: 4/4
- HTTP 200: 4/4
- Frames loaded: 3/4
- Provider titles matched: 1/4
- Videos observed: 0/4

## 2-target retry — 2026-12-07 17:42 UTC

Frame origin: `about:blank`.

| Title | Type | HTTP | Frame | Provider title | Video |
| --- | --- | --- | --- | --- | --- |
| Titanic (1997) | movie | fetch failed | loaded | matched | no |
| Game of Thrones S1E1 | TV | 200 | loaded | matched | no |

The generated `reports/NEXSTREAM_AUDIT.md` and
`public/data/providers/nexstream-audit.json` contain the latest 18:04 UTC
12-target retry. The 13:55 and 14:25 runs reached 12/12 frame loads; the latest
retry loaded 10/12 frames and matched 6/12 titles. Across all runs, no video
was observed. The latest retry is the committed evidence; the clean runs are
preserved here to show the provider's instability.

## What is still true in every run

- Every target that had a published mapping resolved to the correct TMDB id.
- Every generated URL used the documented movie or TV route.
- Where the provider shell resolved sources, its page title identified the
  requested title and TV episode; some shells stayed at "Resolving sources..."
  and did not expose a title.
- The provider's inner video host was never successfully framed.
- No video element was ever observed.
- No rights claim was ever made.
