# Agent 2 — Internal Playback Audit

Generated: 2026-12-05<br>
Machine-readable data:<br>
`data-sources/agent2/playback-audit.json`<br>
`data-sources/agent2/audit-summary.json`

## Executive result

| Question | Answer |
|---|---:|
| Titles with verified internal playback in the public catalogue | **26** |
| Verified source records | **26** |
| New titles/sources imported in this batch | **0** |
| New candidates that are technically 1080p/2160p and browser-playable | **2** (Big Buck Bunny 1080p and 2160p) |
| New candidates cleared for immediate import | **0** |
| New candidates needing human rights/provenance review | **2** |
| New candidate needing audio remux | **1** (Sintel 1080p, AC-3) |
| Broken/mislabeled candidate | **1** (Tears of Steel “1080p” MP4) |
| 1440p sources found | **0** |
| HLS/DASH/ABR sources found | **0** |
| Discovery records with no source | **30,000** |

The public catalogue has **26 genuinely playable, already-imported sources**. This batch did **not** add any new stream to that catalogue. Two Big Buck Bunny renditions are technically excellent and play in Chromium, but their Internet Archive mirror lacks item-level licence metadata and they need provenance/attribution review before import. Nothing was silently added.

## Status distribution

| Status | Count |
|---|---:|
| `INTERNAL_PLAYBACK_VERIFIED` (existing catalogue) | 26 |
| `INTERNAL_HOSTING_AUTHORIZED_NOT_IMPORTED` | 1 |
| `AUTHORIZED_SOURCE_NEEDS_TECHNICAL_TEST` | 1 |
| `NEEDS_HUMAN_REVIEW` | 2 |
| `BROKEN_SOURCE` | 1 |
| `NO_SOURCE_FOUND` (discovery dataset) | 30,000 |
| `NOT_AUTHORIZED` | 0 |
| `PERMISSION_UNKNOWN` | 0 |

`PERMISSION_UNKNOWN` is zero only because no permission claim was made for the 30,000 records with no source. They are `NO_SOURCE_FOUND`, not “probably allowed”.

## Existing 26 playable records

All 26 catalogue entries have `INTERNAL_PLAYBACK_ALLOWED` evidence with an HTTP 206 range response and a public-domain or CC licence recorded by the catalogue. They are exported with `playback_test_status: INTERNAL_PLAYBACK_VERIFIED`.

Licence distribution in the existing catalogue:

| Licence | Count |
|---|---:|
| Public Domain Mark 1.0 (US evidence) | 24 |
| CC BY 3.0 | 1 |
| CC0 1.0 | 1 |

The 24 public-domain records are marked as US-jurisdiction evidence. They are not represented as worldwide public domain. This is an existing catalogue claim; this audit did not independently re-clear all 24 titles in every territory.

### Independent resolution samples

Three existing sources were checked again with FFprobe. All three are SD despite catalogue labels such as “standard” or “high”:

| Title | Source label | Measured | Codec | Result |
|---|---|---|---:|---|
| Sintel (`m-45745`) | standard | 564×240 | H.264 | SD |
| House on Haunted Hill (`m-15856`) | high | 640×480 | H.264 | SD |
| The Stranger (`m-20246`) | standard | 640×480 | H.264 | SD (earlier probe; retry timed out) |

The player does not trust those labels. It shows the dimensions reported by the actual video element.

## New candidates

| Title | Candidate | Measured | Audio | Browser | Status |
|---|---|---|---:|---|---|---|
| Big Buck Bunny | 1080p MP4, IA mirror | 1920×1080, H.264, 24 fps, 4.33 Mbps | AAC stereo | Played | `NEEDS_HUMAN_REVIEW` |
| Big Buck Bunny | 2160p MP4, IA mirror | 3840×2160, H.264, 60 fps, 8.00 Mbps | AAC stereo | Played | `NEEDS_HUMAN_REVIEW` |
| Sintel | 1080p MKV, Blender host | 1920×818, H.264, 24 fps, 10.56 Mbps | AC-3 5.1 | Video played; audio not decodable in Chromium | `AUTHORIZED_SOURCE_NEEDS_TECHNICAL_TEST` |
| Sintel | “1080p” MP4, IA mirror | 1126×480, H.264, 24 fps, 0.68 Mbps | AAC stereo | Not retested | `INTERNAL_HOSTING_AUTHORIZED_NOT_IMPORTED` |
| Tears of Steel | “1080p” MP4, IA mirror | 864×360, H.264, 24 fps, 0.70 Mbps | Not verified | `MEDIA_ERR_SRC_NOT_SUPPORTED` (code 4) | `BROKEN_SOURCE` |

### Why Big Buck Bunny is not imported yet

The work is CC BY 3.0 and the Blender Foundation explicitly permits commercial reuse and distribution with attribution. However, the Internet Archive item used for the direct MP4 has **no item-level licence metadata**. The filename matches the official Blender rendition, and the measured dimensions/codecs are plausible, but exact-file provenance has not been proven by checksum against a Blender-published master. Importing it would require either:

1. checksum/provenance verification against the official Blender asset, or
2. re-hosting the file ourselves with a clear attribution page.

Until then it is not shown as playable.

### Why Sintel 1080p is not imported yet

The video dimensions are real: 1920×818. But the only audio stream is **AC-3 5.1**. Chromium on the test device plays the video track while failing to decode the audio. A complete movie must have working audio, so this source needs an AAC/Opus remux and authorised hosting before import.

### Why Tears of Steel is rejected

The file is openly named `tears_of_steel_1080p.mp4`, but FFprobe measured **864×360**. The filename is not evidence of resolution. Chromium also returned media error 4 for that URL in the test. It is neither HD nor reliably playable.

## Player integration state

The internal player now:

- displays measured resolution, not the publisher quality label;
- distinguishes unknown dimensions from SD/HD;
- applies aspect-aware classification (a 1920×818 scope frame is 1080p-class, not 720p);
- validates VTT files before showing cues;
- keeps Arabic RTL subtitle direction;
- throttles progress writes and respects completion thresholds;
- offers “Start over” after a resume and clears the saved entry;
- explains when only one audio track exists instead of showing a fake audio selector;
- does not show a quality selector when no real rendition ladder exists;
- keeps retry/error states for real failures.

There is still **no audio selector**, **no quality selector**, **no HLS/DASH**, **no episode next/previous control**, and **no autoplay-next** because the catalogue does not contain the data those controls require.

## Browser regression result

Command:

```bash
npm run build
npm run preview -- --port 4187 --strictPort
node scripts/test/player-browser.mjs
```

Result: **15/15 player checks passed**:

- measured SD (564×240) displayed;
- unknown resolution stays “Unknown” on failure;
- resume at 2:00 and Start over;
- Start over clears saved progress;
- Arabic subtitle visible and RTL;
- audio availability text, no fake selector;
- no unsupported 1080p/4K/auto quality switch;
- media failure shows an alert and does not fake success;
- no unexpected browser console errors.

Accessibility audit: **17/17 groups, 0 issues**. Unit tests: **61/61**. Production build: passed.

## Exact import decision

No new row should be added to the public streaming catalogue from this batch. The two Big Buck Bunny candidates are the only sensible future imports, and only after a provenance review. This is deliberately conservative: a technically playable file with unclear mirror provenance is not the same as an authorised CINEMAX source.
