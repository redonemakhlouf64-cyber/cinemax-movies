# Agent 4 — TMDB + NexStream security review

Updated: 2026-12-06
Live execution evidence: `reports/TMDB_NEXSTREAM_EXECUTION.md`

## Credential boundaries

| Credential | Where it is used | Where it must never go |
| --- | --- | --- |
| `TMDB_API_READ_ACCESS_TOKEN` / `TMDB_API_KEY` | server/build scripts and GitHub Actions | browser bundle, `VITE_*`, public JSON, logs, reports |
| `NEXSTREAM_API_KEY` | build-time config and audit script | git, chat, screenshots, issue text, unredacted reports |

`TMDB_API_READ_ACCESS_TOKEN` is sent as `Authorization: Bearer …` only by
`scripts/lib/tmdb.mjs`. The supplied TMDB v3 key is sent as `?api_key=…` by the
same server-side client. When both forms are configured, the client prefers the
v3 key so a stale bearer token cannot override a working key. Error objects
expose endpoint and status, never the request URL or credential. The browser
TMDB modules contain only types, URL image helpers, and normalisation logic;
they do not send credentialed requests.

The NexStream key is read from `NEXSTREAM_API_KEY` at build time and written to
`public/data/providers/nexstream.json`. That file is gitignored and the secret
test checks that it is not tracked. It is then copied into `dist/` because the
provider requires the key in the iframe URL.

## Accepted exposure: provider key in iframe URL

The provider documents its embed URLs as `?apikey=...` and states the key is
domain-locked and time-limited. This means:

- The key is visible in the browser network panel, the DOM, and the iframe
  `src`.
- It must be treated as public-within-the-site, not as a server secret.
- Domain locking is the only control that prevents use from other origins.
- A leaked key can be used until it expires or is rotated; rotation requires a
  provider dashboard action and a rebuild.
- CINEMAX cannot hide the key behind a proxy without inventing an undocumented
  provider endpoint or violating iframe requirements.

This exposure is stated in the UI and in the integration reports. It is not
described as secret.

## Live credential tests

- TMDB: the supplied v3 key authenticated live `/movie` and `/tv` requests.
  18/18 published mappings passed exact title/year verification.
- NexStream: the supplied `nx_…` key generated all 12 documented movie/TV URLs.
  The latest 12-target retry returned HTTP 200 for 11/12 direct checks, loaded
  10/12 iframes, and matched 6/12 provider titles. The clean 13:55 run reached
  12/12 frames and 12/12 titles; the final 14:25 run reached 12/12 frames and
  11/12 titles. The provider is flaky, but no run observed a
  video. The Princess Mononoke shell stayed at "Resolving sources..." and did
  not expose a matching title.
- The key was exercised from the owner's GitHub Pages frame origin, not only
  from `about:blank`.
- The audit never wrote the unredacted key; URLs are redacted with
  `[redacted]` in reports, JSON, and diagnostics.

## Playback and rights claims

- The external frame is sandboxed with `allow-scripts allow-same-origin
  allow-forms allow-presentation`, without `allow-popups`.
- Fullscreen, autoplay, encrypted media, and picture-in-picture are allowed
  because provider players require them.
- A loaded iframe only proves the frame loaded. It does not prove licensing,
  territory rights, correct video content, or successful playback.
- The live audit observed **no video element** in any of the 12 targets. The
  provider shell embedded `https://embedmaster.link/…`, which returned 403 and
  `X-Frame-Options: sameorigin`. Playback is therefore **not verified**.
- The external provider is offered only for records already approved by the
  published moderation pipeline (`safety === SAFE` or
  `moderationStatus === SAFE`). TMDB metadata is not a safety certification.
- No raw video URL, undocumented endpoint, episode, playback success, or rights
  claim is invented.
- Rights remain `PERMISSION_UNKNOWN` for every target.

## Network and content controls

- TMDB requests are limited to `https://api.themoviedb.org/3`, with retry on
  429/5xx and no credential in error text.
- NexStream base URLs are restricted to `https://api.codespecters.com`.
- Provider diagnostics redact `apikey` before writing reports or JSON.
- The audit workflow uploads a redacted artifact rather than committing an
  unredacted URL or page HTML.
- The app has no CSP that would silently block the documented provider frame;
  if a CSP is added later, `frame-src https://api.codespecters.com` and the
  required media permissions must be reviewed explicitly.

## Residual risks

1. Provider key visible in the public bundle and iframe URL.
2. The provider's downstream player host currently returns 403 and refuses
   framing, so external playback is unavailable.
3. Cross-origin iframe means CINEMAX cannot verify the actual video title,
   episode, language, or playback state.
4. Rights and territory permission remain unknown unless separately reviewed;
   a paid subscription is not a redistribution licence.
5. TV/anime mapping coverage is currently 18 records; the rest need the secure
   incremental resolver.
6. The provider can change or remove the embed contract; the audit workflow
   should be run regularly.
