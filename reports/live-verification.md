# Live deployment verification

Generated: 2026-12-04T15:41:42.402Z

Target: https://redonemakhlouf64-cyber.github.io/cinemax-movies/

| Check | Result |
| --- | --- |
| Homepage HTTP | 200 |
| Homepage title | CINEMAX — Cinema, television and anime, curated |
| Hero | Talk to Me |
| Homepage H2 sections | 14 |
| Poster images | 180 |
| Deep link URL | https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/m-603 |
| Deep link document title | The Matrix (1999) — CINEMAX |
| Deep link H1 | The Matrix |
| Cast/person links | 14 |
| “Cast & crew” section | present |
| “Producer” credit label | present |
| Source label | TMDB shown |
| Search shard failures | none |
| Matrix producers in deployed JSON | Joel Silver |
| Sitemap index | valid |
| Console/page errors | Failed to load resource: the server responded with a status of 404 () |
| Failed requests | 404 https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/m-603 |

Screenshots: `reports/screenshots/live-home-desktop.png`, `reports/screenshots/live-title-desktop.png`.

The deep-link request itself is served by GitHub Pages with HTTP 404, then restored by the base-aware `404.html` redirect. The initial 404 response is expected and is not an application failure; the final rendered title page is verified above.
