# Streaming architecture

## Policy

A title reaches the player only through `INTERNAL_PLAYBACK_ALLOWED`. That status
is generated, not typed into a component. Unknown permission is treated as
unauthorized. A provider that is external-view-only is not exposed as a watch
button.

The public catalogue and playback catalogue are separate:

- `public/data/titles/` — 40,015 metadata titles.
- `public/data/streaming/catalog.json` — 26 verified playable titles.

## Runtime flow

1. `StreamingProvider` loads `public/data/streaming/catalog.json`.
2. `provider-registry` registers the generated provider descriptors.
3. `useStreaming().resolve(titleId)` runs `resolvePlayback()`:
   - status must be `INTERNAL_PLAYBACK_ALLOWED`;
   - source authorization must be internal;
   - source must be an HTTPS native video;
   - policy and region checks must not forbid it;
   - only then is a resolved source list returned.
4. `Watch` loads title metadata and resolved sources, then renders
   `VideoPlayer`.
5. `PlaybackProvider` saves local progress, recent views and player preferences.

## Source shape

Each source includes provider, type, URL, MIME type, duration, licence, rights
holder, jurisdiction, allowed regions, embedding mode, authorization status,
status, verification evidence and verified subtitle tracks.

Subtitle tracks include language, label, format, source, licence, attribution,
verification flag, cue count and RTL flag.

## Player

`src/components/player/VideoPlayer.tsx` is a native `<video>` player:

- source and subtitle menus;
- play/pause, timeline, volume/mute, speed, fullscreen;
- keyboard controls;
- resume and local progress;
- loading, buffering, ended and error states;
- retry and another-source actions;
- subtitle size, colour, background, position and delay;
- RTL caption direction when the verified track is RTL.

Playback sessions are represented by `src/services/streaming/playback-session.ts`
and `playback-error-handler.ts`. They do not create a server session; they make
the local player state honest.

## Episodes

Episode metadata is generated separately from playback:

- `scripts/build-episodes.py` uses IMDb public datasets;
- `public/data/episodes/<title-id>.json` is fetched only on a series detail
  page;
- `public/data/episodes/index.json` and `summary.json` provide coverage counts;
- no episode source exists, so every episode row explicitly says unavailable;
- duplicate IMDb numbers are written as unnumbered rather than duplicated.

## Validation

- `scripts/validate-data.mjs` checks source structure, HTTPS, licences,
  authorization, local VTT existence, WEBVTT headers, RTL flags, episode counts,
  season/number consistency, duplicate episode IDs, orphan series and the
  moderation boundary.
- `scripts/validate-site.mjs` plays a verified source in Chromium, checks the
  clock, tests keyboard seek, selects Arabic subtitles at a verified cue,
  checks RTL, switches seasons, filters episodes, verifies unavailable states,
  tests mobile/landscape and captures screenshots.
