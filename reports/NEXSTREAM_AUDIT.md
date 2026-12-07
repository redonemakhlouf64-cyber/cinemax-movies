# NexStream audit

Generated: 2026-12-07T18:04:32.551Z
Browser: local Chromium (/data/data/com.termux/files/usr/bin/chromium-browser), frame origin https://redonemakhlouf64-cyber.github.io/cinemax-movies/
Selection: all 12 generated targets

## Live result summary

- IDs resolved from the published map: 12/12
- URLs generated: 12/12
- HTTP 200 responses: 11/12
- Provider iframes loaded: 10/12
- Provider page titles matching the request: 6/12
- Downstream player blocked: 6/12
- Videos observed: 0/12
- Correct video content confirmed: 0/12

The browser recorded these external errors: Failed to load resource: net::ERR_CONNECTION_CLOSED. The provider shell resolves the requested TMDB title, but its inner video host refuses framing, so no video element exists to observe.

| Title | Type | TMDB | ID resolved | URL generated | HTTP | Iframe loaded | Video observed | Provider title matched | Correct video content | Rights | Classification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Princess Mononoke (1997) | movie | 128 | yes | yes | 200 | no | no | no | no | PERMISSION_UNKNOWN | BROKEN_LINK |
| The Equalizer 2 (2018) | movie | 345887 | yes | yes | 200 | yes | no | yes | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| Allied (2016) | movie | 369885 | yes | yes | 200 | yes | no | yes | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| Miller's Crossing (1990) | movie | 379 | yes | yes | 200 | yes | no | yes | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| Titanic (1997) | movie | 597 | yes | yes | — | yes | no | no | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| The Hitchhiker's Guide to the Galaxy (2005) | movie | 7453 | yes | yes | 200 | yes | no | no | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| In the Mood for Love (2000) | movie | 843 | yes | yes | 200 | yes | no | yes | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| Ties That Bind (2015) — S1 E1 | tv | 63610 S1E1 | yes | yes | 200 | yes | no | no | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| George Lopez (2002) — S1 E1 | tv | 3308 S1E1 | yes | yes | 200 | no | no | no | no | PERMISSION_UNKNOWN | HTTP_ONLY |
| Hunting Season (2012) — S1 E1 | tv | 68151 S1E1 | yes | yes | 200 | yes | no | yes | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| Game of Thrones (2011) — S1 E1 | tv | 1399 S1E1 | yes | yes | 200 | yes | no | yes | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| Stalker (2014) — S1 E1 | tv | 60796 S1E1 | yes | yes | 200 | yes | no | no | no | PERMISSION_UNKNOWN | UNAVAILABLE |

## Per-target evidence

### Princess Mononoke (1997)

- ID resolved: yes (TMDB map evidence: Existing TMDB sourceId /movie/128 verified with exact title/year; catalogue title "Princess Mononoke" (1997), IMDb tt0119698.)
- URL generated: https://api.codespecters.com/embed/movie/128?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: no
- Provider page title: —
- Provider title matched requested title/episode: no
- Downstream player: none
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: none recorded
- Classification: BROKEN_LINK

### The Equalizer 2 (2018)

- ID resolved: yes (TMDB map evidence: Existing TMDB sourceId /movie/345887 verified with exact title/year; catalogue title "The Equalizer 2" (2018), IMDb tt3766354.)
- URL generated: https://api.codespecters.com/embed/movie/345887?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: yes — https://api.codespecters.com/embed/movie/345887?apikey=%5Bredacted%5D
- Provider page title: The Equalizer 2 | NexStream
- Provider title matched requested title/episode: yes
- Downstream player: https://embedmaster.link/movie/345887 → no response, error=fetch failed
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: none recorded
- Classification: UNAVAILABLE

### Allied (2016)

- ID resolved: yes (TMDB map evidence: Existing TMDB sourceId /movie/369885 verified with exact title/year; catalogue title "Allied" (2016), IMDb tt3640424.)
- URL generated: https://api.codespecters.com/embed/movie/369885?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: yes — https://api.codespecters.com/embed/movie/369885?apikey=%5Bredacted%5D
- Provider page title: Allied | NexStream
- Provider title matched requested title/episode: yes
- Downstream player: https://embedmaster.link/movie/369885 → no response, error=fetch failed
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: none recorded
- Classification: UNAVAILABLE

### Miller's Crossing (1990)

- ID resolved: yes (TMDB map evidence: Existing TMDB sourceId /movie/379 verified with exact title/year; catalogue title "Miller's Crossing" (1990), IMDb tt0100150.)
- URL generated: https://api.codespecters.com/embed/movie/379?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: yes — https://api.codespecters.com/embed/movie/379?apikey=%5Bredacted%5D
- Provider page title: Miller's Crossing | NexStream
- Provider title matched requested title/episode: yes
- Downstream player: https://embedmaster.link/movie/379 → 403, cf-mitigated=challenge, x-frame-options=SAMEORIGIN
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: none recorded
- Classification: UNAVAILABLE

### Titanic (1997)

- ID resolved: yes (TMDB map evidence: Documented NexStream movie example /embed/movie/597; catalogue title Titanic (1997), IMDb tt0120338.)
- URL generated: https://api.codespecters.com/embed/movie/597?apikey=%5Bredacted%5D
- HTTP response: no response
- Iframe loaded: yes — https://api.codespecters.com/embed/movie/597?apikey=%5Bredacted%5D
- Provider page title: NexStream Player
- Provider title matched requested title/episode: no
- Downstream player: none
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: none recorded
- Classification: UNAVAILABLE

### The Hitchhiker's Guide to the Galaxy (2005)

- ID resolved: yes (TMDB map evidence: Existing TMDB sourceId /movie/7453 verified with exact title/year; catalogue title "The Hitchhiker's Guide to the Galaxy" (2005), IMDb tt0371724.)
- URL generated: https://api.codespecters.com/embed/movie/7453?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: yes — https://api.codespecters.com/embed/movie/7453?apikey=%5Bredacted%5D
- Provider page title: NexStream Player
- Provider title matched requested title/episode: no
- Downstream player: none
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: Failed to load resource: net::ERR_CONNECTION_CLOSED
- Classification: UNAVAILABLE

### In the Mood for Love (2000)

- ID resolved: yes (TMDB map evidence: Existing TMDB sourceId /movie/843 verified with exact title/year; catalogue title "In the Mood for Love" (2000), IMDb tt0118694.)
- URL generated: https://api.codespecters.com/embed/movie/843?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: yes — https://api.codespecters.com/embed/movie/843?apikey=%5Bredacted%5D
- Provider page title: In the Mood for Love | NexStream
- Provider title matched requested title/episode: yes
- Downstream player: https://embedmaster.link/movie/843 → 403, cf-mitigated=challenge, x-frame-options=SAMEORIGIN
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: none recorded
- Classification: UNAVAILABLE

### Ties That Bind (2015) — S1 E1

- ID resolved: yes (TMDB map evidence: IMDb tt4671682 → TMDB TV 63610 (title/year match); catalogue title "Ties That Bind" (2015), IMDb tt4671682.)
- URL generated: https://api.codespecters.com/embed/tv/63610/1/1?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: yes — https://api.codespecters.com/embed/tv/63610/1/1?apikey=%5Bredacted%5D
- Provider page title: NexStream Player
- Provider title matched requested title/episode: no
- Downstream player: none
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: Failed to load resource: net::ERR_CONNECTION_CLOSED
- Classification: UNAVAILABLE

### George Lopez (2002) — S1 E1

- ID resolved: yes (TMDB map evidence: IMDb tt0310460 → TMDB TV 3308 (title/year match); catalogue title "George Lopez" (2002), IMDb tt0310460.)
- URL generated: https://api.codespecters.com/embed/tv/3308/1/1?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: no
- Provider page title: —
- Provider title matched requested title/episode: no
- Downstream player: none
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: none recorded
- Classification: HTTP_ONLY

### Hunting Season (2012) — S1 E1

- ID resolved: yes (TMDB map evidence: IMDb tt2368518 → TMDB TV 68151 (title/year match); catalogue title "Hunting Season" (2012), IMDb tt2368518.)
- URL generated: https://api.codespecters.com/embed/tv/68151/1/1?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: yes — https://api.codespecters.com/embed/tv/68151/1/1?apikey=%5Bredacted%5D
- Provider page title: Hunting Season — S01E01 | NexStream
- Provider title matched requested title/episode: yes
- Downstream player: https://embedmaster.link/tv/68151/1/1 → 403, cf-mitigated=challenge, x-frame-options=SAMEORIGIN
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: none recorded
- Classification: UNAVAILABLE

### Game of Thrones (2011) — S1 E1

- ID resolved: yes (TMDB map evidence: Documented NexStream TV example /embed/tv/1399/1/1; catalogue title Game of Thrones (2011), IMDb tt0944947.)
- URL generated: https://api.codespecters.com/embed/tv/1399/1/1?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: yes — https://api.codespecters.com/embed/tv/1399/1/1?apikey=%5Bredacted%5D
- Provider page title: Game of Thrones — S01E01 | NexStream
- Provider title matched requested title/episode: yes
- Downstream player: https://embedmaster.link/tv/1399/1/1 → 403, cf-mitigated=challenge, x-frame-options=SAMEORIGIN
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: none recorded
- Classification: UNAVAILABLE

### Stalker (2014) — S1 E1

- ID resolved: yes (TMDB map evidence: IMDb tt3560094 → TMDB TV 60796 (title/year match); catalogue title "Stalker" (2014), IMDb tt3560094.)
- URL generated: https://api.codespecters.com/embed/tv/60796/1/1?apikey=%5Bredacted%5D
- HTTP response: 200 (text/html; charset=utf-8)
- Iframe loaded: yes — https://api.codespecters.com/embed/tv/60796/1/1?apikey=%5Bredacted%5D
- Provider page title: NexStream Player
- Provider title matched requested title/episode: no
- Downstream player: none
- Video observed: no
- Correct video content confirmed: no
- Rights status: PERMISSION_UNKNOWN
- Browser errors: Failed to load resource: net::ERR_CONNECTION_CLOSED
- Classification: UNAVAILABLE

## Verification levels

- **ID resolved**: the target matches the committed TMDB id map. This is metadata resolution, not playback.
- **URL generated**: the documented route was built with the provider key. The key is redacted in this report and JSON.
- **HTTP response**: a direct request to the provider route. A 200 response only proves the player shell was served.
- **Iframe loaded**: a real browser attached the provider frame. It does not prove the inner video host allows framing.
- **Downstream player**: the provider shell's inner source URL was fetched directly. A 403/Cloudflare challenge means the shell is not playable even though the shell loaded.
- **Video observed**: only true when the browser found a media element with `readyState >= 2` or `currentTime > 0`.
- **Provider title matched**: the provider page title contained the requested title and TV season/episode marker.
- **Correct video content confirmed**: **false**. The provider is cross-origin and does not expose an authoritative frame-level title, episode, language, or playback state.
- **Rights/permission verified**: **no** unless separately recorded. A provider subscription is not a redistribution or public-performance licence.

## Security

The audit never writes the unredacted `apikey` to the report or public JSON. Provider URLs and browser resource URLs are redacted. The key is still visible in the browser iframe URL by the provider's documented design; it is domain-locked, not secret.
