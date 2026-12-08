# NexStream playback verification

Date: 2026-12-08 · Live site: `https://redonemakhlouf64-cyber.github.io/cinemax-movies/`
Release: `main` @ `18062d2` · Pages run `48068441756`

## Target

- Route: `/watch/m-603` (`The Matrix`, TMDB 603)
- Provider: **NexStream by CodeSpecter**
- CINEMAX disclosure: “EXTERNAL PROVIDER · playback status: not independently verified”

## Result

**Playback is not verified. The provider iframe is blocked before a video can load.**

The CINEMAX page and its external-provider disclosure render correctly, and the
outer NexStream embed responds with HTTP 200. However, the provider’s nested
player never becomes playable:

1. `api.codespecters.com/embed/movie/603` loads with HTTP 200 and embeds
   `https://embedmaster.link/movie/603`.
2. `embedmaster.link/movie/603` returns **HTTP 403** with
   `cf-mitigated: challenge` and `X-Frame-Options: SAMEORIGIN`.
3. Chromium refuses to render the nested player:
   `Refused to display 'https://embedmaster.link/' in a frame because it set
   'X-Frame-Options' to 'sameorigin'.`
4. No `<video>` element is created and no `.m3u8`, `.mp4`, or other media
   request is made. Only the provider’s fallback surface is visible.
5. The fallback “Reload” and “I have disabled it” controls do not start
   playback. Clicking the player surface and pressing Space also produce no
   media request.
6. The same result occurs in **headed Chromium under Xvfb** with a normal
   desktop user agent, so this is not solely a headless-automation artifact.

The provider’s own ad/analytics requests also fail with 403/aborted responses,
and the Cloudflare Turnstile script does not load.

## Header evidence

`https://api.codespecters.com/embed/movie/603`:

- HTTP 200
- `access-control-allow-origin: *`
- `server: cloudflare`

`https://embedmaster.link/movie/603`:

- HTTP 403
- `cf-mitigated: challenge`
- `x-frame-options: SAMEORIGIN`
- `cross-origin-resource-policy: same-origin`

The API key in the outer embed URL is deliberately omitted from this report.

## Release impact

- The live UI correctly states that NexStream is external and **not
  independently verified**.
- No claim of NexStream playback success is made.
- No DRM, Cloudflare, CSP, or `X-Frame-Options` bypass was attempted; the
  provider gate was left intact.
- This is a provider-side framing/Cloudflare block, not a CINEMAX player
  regression. The internal, CINEMAX-hosted playback path remains independently
  verified on `/watch/m-45745`.

## Follow-up

To restore embedded NexStream playback, the provider must either:

- serve a frameable player URL without the Cloudflare challenge for the embed
  origin, or
- provide an officially supported top-level player URL that users can open
  directly.

Until then, keep the current truthful disclosure and do not mark the provider
as verified.
