# Agent 4 — TMDB + NexStream security review

## Credential boundaries

| Credential | Where it is used | Where it must never go |
| --- | --- | --- |
| `TMDB_API_READ_ACCESS_TOKEN` / `TMDB_API_KEY` | server/build scripts and GitHub Actions | browser bundle, `VITE_*`, public JSON, logs, reports |
| `NEXSTREAM_API_KEY` | build-time config and audit script | git, chat, screenshots, issue text, unredacted reports |

`TMDB_API_READ_ACCESS_TOKEN` is sent as `Authorization: Bearer …` only by
`scripts/lib/tmdb.mjs`. Error objects expose endpoint and status, never the
request URL or credential. The browser TMDB modules contain only types, URL
image helpers, and normalisation logic; they do not send credentialed requests.

The NexStream key is read from `NEXSTREAM_API_KEY` at build time and written to
`public/data/providers/nexstream.json`. That file is gitignored and the secret
test checks that it is not tracked. It is then copied into `dist/` because the
provider requires the key in the iframe URL.

## Accepted exposure: provider key in iframe URL

The provider documents its embed URLs as `?apikey=...` and states the key is
domain-locked and valid for 30 days. This means:

- The key is visible in the browser network panel and iframe `src`.
- It must be treated as public-within-the-site, not as a server secret.
- Domain locking is the only control that prevents use from other origins.
- A leaked key can be used until it expires or is rotated; rotation requires a
  provider dashboard action and a rebuild.
- CINEMAX cannot hide the key behind a proxy without inventing an undocumented
  provider endpoint or violating iframe requirements.

This exposure is stated in the UI and in the integration report. It is not
described as secret.

## Playback and rights claims

- The external frame is sandboxed with `allow-scripts allow-same-origin
  allow-forms allow-presentation`, without `allow-popups`.
- Fullscreen, autoplay, encrypted media, and picture-in-picture are allowed
  because provider players require them.
- A loaded iframe only proves the frame loaded. It does not prove licensing,
  territory rights, correct content, or successful playback.
- The external provider is offered only for records already approved by the
  published moderation pipeline (`safety === SAFE` or
  `moderationStatus === SAFE`). TMDB metadata is not a safety certification.
- No raw video URL, undocumented endpoint, episode, or playback success is
  invented.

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

1. Provider key visible in the public bundle/iframe URL.
2. Provider account, domain lock, and real playback were not tested because no
   credential was available to this process.
3. Cross-origin iframe means CINEMAX cannot verify the actual title, episode,
   language, or playback state.
4. Rights and territory permission remain unknown unless separately reviewed;
   a paid subscription is not a redistribution licence.
5. TV/anime mapping coverage is currently two seed records; the rest need the
   secure TMDB resolver.
6. The provider can change or remove the embed contract; the audit workflow
   should be run regularly.
