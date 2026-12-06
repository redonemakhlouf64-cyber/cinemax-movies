# Deep-link production verification

- Site: https://redonemakhlouf64-cyber.github.io/cinemax-movies/
- Generated: 2026-12-06T09:48:32.130Z
- Result: **25/25 checks passed**

Asserts the React route actually restored and rendered the expected
content — a plain HTTP 200 is not treated as success.

| Status | Check | Detail |
| --- | --- | --- |
| PASS | Title deep link restores React route | h1="Sintel" |
| PASS | Title deep link stays on CINEMAX origin | https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/m-45745 |
| PASS | Title deep link exposes watch route | /cinemax-movies/watch/m-45745 |
| PASS | Refresh of title URL re-renders the title | h1="Sintel" |
| PASS | Refresh stays on CINEMAX origin | https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/m-45745 |
| PASS | Series deep link restores React route | h1="Stalker" |
| PASS | Series renders episode rows | 20 rows |
| PASS | Series stays on CINEMAX origin | https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/t-86 |
| PASS | Refresh of series URL keeps episodes | 20 rows, h1="Stalker" |
| PASS | Back navigation restores previous route | url=https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/m-45745 h1="Sintel" |
| PASS | Back navigation stays on origin | https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/m-45745 |
| PASS | Forward navigation restores next route | url=https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/t-86 h1="Stalker" |
| PASS | Forward navigation stays on origin | https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/t-86 |
| PASS | Person page renders (no portrait) | h1="Buster Keaton" |
| PASS | Person page stays on origin (no portrait) | https://redonemakhlouf64-cyber.github.io/cinemax-movies/person/p-8635 |
| PASS | Person page renders (live portrait) | h1="Famke Janssen" |
| PASS | Person page stays on origin (live portrait) | https://redonemakhlouf64-cyber.github.io/cinemax-movies/person/p-10696 |
| PASS | No dead image requests on person pages | none |
| PASS | Browse watchable filter returns results | 48 cards after 4463ms |
| PASS | Browse watchable filter shows verified titles | 24 badge(s) |
| PASS | Browse stays on origin | https://redonemakhlouf64-cyber.github.io/cinemax-movies/browse?watchable=1 |
| PASS | No console errors | none |
| PASS | No failed network requests | none |
| PASS | No non-deep-link HTTP errors | none |
| PASS | Deep-link 404s are the Pages redirect (expected) | 9 deep-link 404 response(s), redirect recovered each time |

## Console errors seen (after filtering expected Pages 404s)

- None.

## Failed requests seen (after filtering in-flight cancellations)

- None.

