# Internal playback validation

Generated: 2026-12-04

## Source verification

The importer (`scripts/import-streaming.mjs`) checked every candidate with an
HTTP range request before it entered the public catalogue.

| Measure | Result |
| --- | ---: |
| Configured films | 26 |
| Verified titles | 26 |
| Verified sources | 26 |
| Broken sources | 0 |
| Media hosts | `archive.org` (direct HTTPS media files) |
| Licences | Public Domain Mark 1.0, CC0 1.0, CC BY 3.0 |
| Subtitle tracks | 15 |
| Browser-exposed external watch redirects | 0 |

Each source carries:

- provider ID and display name;
- direct HTTPS media URL;
- MIME type and duration;
- source bytes and HTTP range status;
- explicit licence and rights holder;
- recorded jurisdiction;
- authorization status `INTERNAL_PLAYBACK_ALLOWED`;
- verification timestamp and evidence.

The full per-source table is in `reports/internal-source-validation.md`. The
licence table is in `reports/license-audit.md`.

## Browser playback proof

The production-preview test (`npm run test:site`) opens the watch route for the
first verified title, waits for the media element, presses the real Play
control, and waits for both state and clock movement.

Verified in the latest run:

- watch route: `/watch/m-45745`;
- player element: present;
- media source:
  `https://archive.org/download/Sintel/sintel-2048-stereo_512kb.mp4`;
- session state: `playing`;
- media clock: advanced beyond 0;
- keyboard `ArrowRight`: advanced from 0.4s to 5.4s;
- subtitle menu: 16 choices;
- Arabic selected and visible at the verified cue with RTL direction;
- mobile and landscape: 0 horizontal overflow;
- no console errors, page exceptions or failed app/data requests.

Latest result: **52/52 checks passed**. See `reports/validation-report.md`.

## Player behaviour

- Native HTML5 `<video>`; no fake canvas clock and no “playback” claim based on
  a thumbnail.
- Real controls: play/pause, timeline seek, volume, mute, speed, fullscreen.
- Keyboard: Space/K play/pause, Left/Right seek, Up/Down volume, F fullscreen,
  M mute, C subtitles, Escape closes menus.
- Visible loading, buffering, ended, error and retry states.
- The error state can retry the same verified source or choose another verified
  source; it does not send the visitor to an external site.
- Resume: local progress is restored when a position exists.
- Progress is written every few time updates and on pause/end, locally.
- The source picker only lists sources that passed policy for the same title.
- The subtitle picker only lists verified parseable VTT tracks.
- Playback preferences persist in `localStorage`.

## Episode playback

No episode has a verified internal source. The series page therefore shows:

- real episode metadata for the selected season;
- a per-episode unavailable label;
- a notice that playback **and subtitle** tracks are not verified;
- no fake `WATCH NOW` button and no seasonal autoplay promise.

`reports/missing-episodes.md` records the 5 series without matched episode rows
and the 0 episodes with verified internal playback.

## What is not proven

- Playback of the 25 other verified sources was structurally verified with HTTP
  range requests; the automated browser run tunes and plays one source
  end-to-end (*Sintel*). Browser codec support varies by device.
- No DRM, adaptive bitrate ladder or protected delivery exists.
- No geoblocking. The recorded jurisdiction is disclosed; it is not a global
  legal determination.
- No offline download or server-side session.
