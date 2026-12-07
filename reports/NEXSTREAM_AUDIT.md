# NexStream audit

Generated: 2026-12-07T17:42:48.341Z
Browser: local Chromium (/data/data/com.termux/files/usr/bin/chromium-browser), frame origin about:blank
Selection: subset m-597, t-82 of 12 generated targets

## Live result summary

- IDs resolved from the published map: 2/2
- URLs generated: 2/2
- HTTP 200 responses: 1/2
- Provider iframes loaded: 2/2
- Provider page titles matching the request: 2/2
- Downstream player blocked: 2/2
- Videos observed: 0/2
- Correct video content confirmed: 0/2

No browser error was recorded.

| Title | Type | TMDB | ID resolved | URL generated | HTTP | Iframe loaded | Video observed | Provider title matched | Correct video content | Rights | Classification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Titanic (1997) | movie | 597 | yes | yes | — | yes | no | yes | no | PERMISSION_UNKNOWN | UNAVAILABLE |
| Game of Thrones (2011) — S1 E1 | tv | 1399 S1E1 | yes | yes | 200 | yes | no | yes | no | PERMISSION_UNKNOWN | UNAVAILABLE |

## Per-target evidence

### Titanic (1997)

- ID resolved: yes (TMDB map evidence: Documented NexStream movie example /embed/movie/597; catalogue title Titanic (1997), IMDb tt0120338.)
- URL generated: https://api.codespecters.com/embed/movie/597?apikey=%5Bredacted%5D
- HTTP response: no response
- Iframe loaded: yes — https://api.codespecters.com/embed/movie/597?apikey=%5Bredacted%5D
- Provider page title: Titanic | NexStream
- Provider title matched requested title/episode: yes
- Downstream player: https://embedmaster.link/movie/597 → 403, cf-mitigated=challenge, x-frame-options=SAMEORIGIN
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
