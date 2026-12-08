# CINEMAX integration architecture

Status: **adapter layer implemented and tested; not wired into the live player in this phase.**
Base: `89b0a89` (`origin/main` on 2026-12-08).
Hosting constraint: GitHub Pages, React + Vite + TypeScript. No Next.js, Cloudflare migration or new paid service.

## 1. What already existed and must be preserved

CINEMAX already has a working playback registry and player:

- `public/data/streaming/catalog.json` — 26 authorized native sources, 26 verified titles, 15 subtitle languages.
- `public/data/streaming/sources.json` — the playback source registry used by the current player.
- `src/services/streaming/` — provider adapter, embedding permissions, compatibility, source validation, playback session/error handling.
- `src/components/player/VideoPlayer.tsx` — the active player. Another agent owns player changes; this work does not modify it.
- `tools/star01/star01.py` — read-only source monitor added in PR #13. This work reuses its operating model instead of duplicating a scanner.
- Existing TMDB/AniList/NexStream build-time adapters under `src/services/providers/` and `scripts/`.

The new layer is additive: `src/integrations/` contains clean-room contracts and utilities. No catalogue record, player source, subtitle file or existing provider was replaced.

## 2. Module layout

```
src/integrations/
  shared/result.ts              AdapterResult, Diagnostic, failure helpers
  metadata/identity.ts          TMDB/IMDb/AniList/MAL/TVDB identity matching
  playback/capabilities.ts      Browser codec/HLS/DASH/MSE capability detection
  playback/source-classification.ts
                               Native vs official embed vs external vs unverified gate
  providers/source-registry.ts  Canonical source record + publishability rules
  quality/probe.ts              FFprobe JSON -> measured quality report
  subtitles/webvtt.ts           Safe WebVTT parser, SRT conversion, RTL, offsets
  workers/job-contract.ts       Browser/worker job boundary and state machine
```

The modules are dependency-free and use no network or credentials. They can be imported by the app later, but no active UI route was changed to avoid conflicting with the player owner.

## 3. Contracts

### Adapter result

Every expected failure returns:

```ts
{ ok, value, diagnostics: Diagnostic[], failure: { code, message } | null }
```

No adapter throws for a provider outage, invalid payload or unsupported capability.

### Identity

- A shared external ID is decisive.
- A conflicting external ID is a hard rejection.
- A missing ID allows a normalized-title/year/type match, never a silent merge.
- Fuzzy matching below 0.80 is rejected.

### Source classification

- `native` + `INTERNAL_PLAYBACK_ALLOWED` + HTTPS + licence + rights holder + recorded playback evidence = native playback.
- An official iframe is `OFFICIAL_EMBED`, never native.
- `EXTERNAL_ONLY` is an external link only.
- Missing permission or missing evidence is `UNVERIFIED`.
- Broken/expired is `UNAVAILABLE`.

### Source registry

Each record contains the stable media ID, provider, source type, canonical URL, official embed URL, content/media identity, subtitles, declared and measured quality, authorization, verification/playback timestamps, health, failure reason, evidence reference and adapter version.

A record is publishable only when it is native, authorized, healthy and has successful playback evidence. HTTP 206 and a rendered iframe are explicitly insufficient.

### Browser capabilities

The capability probe reports:

- MP4/WebM decode support,
- native HLS,
- HLS/DASH requiring a JavaScript library,
- MSE availability,
- EME, picture-in-picture, fullscreen and frame callback support.

"MSE available" does not mean "HLS works"; the result distinguishes `requires-library` from `native`.

### Quality probe

`parseFfprobeJson` records:

- container and duration,
- codec, real width/height, frame rate, bitrate, pixel format,
- audio tracks and subtitle tracks,
- `nativeResolution`,
- `enhancedResolution: null` unless a separate enhancement report exists.

A transcode or upscale is never reported as a native source upgrade.

### Subtitle utilities

The WebVTT adapter:

- rejects malformed or non-positive cue timings,
- strips HTML/markup and decodes basic entities,
- converts `<br>` to a line break,
- counts cues,
- detects RTL and mixed text,
- converts SRT to WebVTT,
- shifts cues for sync correction.

Machine-generated subtitles are not treated as verified human tracks.

### Worker boundary

GitHub Pages cannot run FFmpeg, Anime4K, Python upscalers or persistent jobs. The job contract defines only:

```
queued -> running -> succeeded | failed | cancelled
```

It carries a local media reference, options, progress and output reference. It carries no credentials and no shell command. The worker decides which installed tool to run.

## 4. Data flow

```
catalogue metadata (build-time)
        |
        v
identity validation  ---> reject ambiguous/conflicting records
        |
        v
source registry record ---> classify native/embed/external/unverified
        |
        +--> playback evidence required before publish
        |
        +--> optional worker probe/transcode/upscale
                    |
                    v
             measured quality + output artefact
                    |
                    v
             native and enhanced kept separate
```

## 5. Security boundaries

| Boundary | Rule |
| --- | --- |
| Browser bundle | No service-role keys, provider secrets or private API tokens. No new network calls. |
| Source URL | HTTPS only; no undocumented extraction or challenge bypass. |
| iframe | Only an explicitly authorized official embed; never treated as native. |
| Subtitle text | Stripped/sanitized; no executable markup. |
| Worker input | Local file reference only; no token in the job or report. |
| Worker shell | Tools are selected by the worker, not by browser-supplied command strings. |
| Identity | No title-only merge; conflicts reject. |
| Publishing | No unverified source replaces a working source. |

## 6. Integration decisions

- **FFmpeg/ffprobe**: integrated as an optional external worker only. The binary is not committed or bundled.
- **hls.js, Shaka Player, dash.js**: adapted as capability references, not added as new dependencies. The player owner must approve any player replacement.
- **WebVTT implementations (vtt.js)**: clean-room parser behaviour reference.
- **Anime4K**: MIT shader reference; no shader runtime is enabled in the web bundle.
- **MALSync, Miru, Seanime**: architecture references only; no GPL/AGPL code copied.
- **Waifu2x-Extension-GUI**: rejected because its license is personal-use only.
- **Torrent/usenet tools and WebTorrent**: rejected for this phase.

## 7. Deliberate non-goals

- No new hosting platform.
- No server-side database or auth reintroduction.
- No Google login or replacement login.
- No automatic import of provider streams.
- No claim that an embed is a playable native source.
- No claim that upscaling creates native resolution.
- No bulk catalogue rebuild.

## 8. Phase status

| Phase | Status |
| --- | --- |
| A — repository audit | Complete: 14 supplied + 61 additional = 75 inspected; 12 rejected. |
| B — architecture | Complete: contracts and boundaries documented and implemented. |
| C — low-risk integrations | Implemented: identity, source registry, capabilities, WebVTT, quality parser, job contract. Tested. |
| D — processing workers | Implemented: external FFprobe worker and measured benchmark. Upscaler/transcoder execution not enabled. |
| E — playback/provider integration | Existing 26 sources audited. 2 frame-verified live; 24 remain UNVERIFIED pending frame evidence. No new provider added. |
| F — catalogue integration | Not started: no new metadata bulk import. |
| G — production QA | Typecheck, lint, unit, policy, data, build and live checks run; draft PR only. |
