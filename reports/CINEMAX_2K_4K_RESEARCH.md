# CINEMAX 2K / 4K Ultra HD — Discovery & Implementation Report

**Date:** 2026-12-05
**Engineer:** Second AI (independent, non-blocking)
**Scope:** free/open-source tooling, real-resolution detection, quality selection, and a lawful path to 720p/1080p/1440p/2160p.
**Bottom line (updated 2026-12-05 17:00 UTC):** the existing 26-source catalogue is still SD, but this audit verified two **out-of-catalogue** Big Buck Bunny renditions at **1920×1080** and **3840×2160** that play in Chromium with AAC audio. They are not imported because the Internet Archive mirror lacks item-level licence metadata. Sintel's official 1080p MKV is 1920×818 but uses AC-3 audio that Chromium cannot decode. No clean 1440p source was found. The player remains a single-file native MP4 player.

---

## 1. Best 10 free/open-source projects discovered

Licences were checked against each project's repository metadata/LICENSE/package file on 2026-12-05. All are free to use; none requires a paid API, credit card, or subscription.

| # | Project | Official GitHub | Licence | Runtime / requirement | Why it matters for CINEMAX |
| --- | --- | --- | --- | --- | --- |
| 1 | **hls.js** | https://github.com/video-dev/hls.js | Apache-2.0 | Browser with Media Source Extensions; no server component | Plays HLS (`.m3u8`) and exposes real quality levels, so a manual/Auto menu can be built from actual renditions |
| 2 | **Shaka Player** | https://github.com/shaka-project/shaka-player | Apache-2.0 | Browser with MSE; optional EME | DASH + HLS client with ABR and variant selection; useful if CINEMAX later needs DASH |
| 3 | **dash.js** | https://github.com/Dash-Industry-Forum/dash.js | BSD-3-Clause | Browser with MSE | Reference MPEG-DASH client; alternative to Shaka for DASH-only sources |
| 4 | **Video.js** | https://github.com/videojs/video.js | Apache-2.0 | Browser; bundled CSS/JS | Mature player framework and accessibility/control patterns; already the reference site's player family |
| 5 | **@videojs/http-streaming (VHS)** | https://github.com/videojs/http-streaming | Apache-2.0 | Browser with MSE; used by Video.js | Adds HLS/DASH playback to Video.js through the same `videojs` API |
| 6 | **videojs-contrib-quality-levels** | https://github.com/videojs/videojs-contrib-quality-levels | Apache-2.0 | Video.js 7/8+ | Exposes the real quality-level list from VHS to UI plugins; prevents inventing a ladder |
| 7 | **silvermine/videojs-quality-selector** | https://github.com/silvermine/videojs-quality-selector | MIT | Video.js + quality-levels plugin | Accessible manual quality menu implementation to study or reuse |
| 8 | **mp4box.js** | https://github.com/gpac/mp4box.js | BSD-3-Clause | Browser/JS; parses MP4 boxes | Reads real track width/height, codec, duration and bitrate from MP4 metadata without playback |
| 9 | **MediaInfo.js** | https://github.com/buzz/mediainfo.js | BSD-2-Clause | Browser or Node; WASM | Extracts real resolution/codec/bitrate metadata from authorized files; useful for import validation |
| 10 | **FFmpeg / FFprobe** | https://github.com/FFmpeg/FFmpeg | LGPL-2.1-or-later (core; optional GPL parts) | Native binary; ffprobe available in this environment | Authoritative metadata probe and, where the licence allows, transcoding/packaging |

**Bonus (not in the top 10):**

- **ffmpeg.wasm** — https://github.com/ffmpegwasm/ffmpeg.wasm — MIT wrapper + FFmpeg licence terms. Browser transcoding is possible but CPU/memory-heavy; not suitable for routine phone playback.
- **sharp** — https://github.com/lovell/sharp — Apache-2.0. Image-only optimisation; not a video solution.
- **Plyr** — https://github.com/sampotts/plyr — MIT, but the repository now states it is deprecated in favour of Video.js 10 and receives security updates only. Not recommended for new work.

**Do not add a library just to show a 4K badge.** hls.js/Shaka/dash.js only help when the source actually publishes multiple renditions. Adding one to a single-file 480p MP4 creates no new quality.

---

## 2. What was actually implemented

New isolated modules (no change to the active player):

- `src/services/playback/resolution.ts`
  - `classifyResolution(width, height)` → `SD` / `720p` / `1080p` / `1440p` / `2160p` / `Unknown`.
  - `resolutionFromVideoElement(video)` reads **real** `videoWidth`/`videoHeight`.
  - `resolutionFromRendition(rendition)` reads manifest/metadata dimensions, bitrate, codec, frame rate.
  - `compareResolutionClaim(label, measured)` detects a label that exceeds the measurement (e.g. `4K-HD` on a 1080p output).
  - `trackResolutionChange(previous, current)` follows ABR changes without guessing.
  - Aspect-aware classification: portrait 1080×1920 is `1080p`; 1920×818 scope is `1080p`; 2560×1080 ultrawide is `1080p`; 720×480 stays SD.
  - Invalid/zero/NaN dimensions become `Unknown`; nothing is inferred.

- `src/services/playback/quality.ts`
  - `buildQualityOptions(renditions, { adaptive })` builds options only from real renditions.
  - Offers `Auto` **only** for an adaptive source with more than one rendition.
  - Deduplicates equal heights, keeps the highest bitrate.
  - `resolveQualitySelection`, `nextQualityOption`, `positionAfterQualitySwitch`.
  - A single MP4 produces one option, not a fake 720p/1080p/4K menu.

- `scripts/test/playback.test.mjs` — unit coverage for classification, claim comparison, ABR, option construction, fake-ladder prevention and position preservation.
- `src/services/playback/index.ts` — barrel export for integration.

**Not implemented in the UI:** a quality button. The current source model has one URL and one `quality` string per source. Rendering a selector from that string would be exactly the misleading behaviour the mission forbids.

---

## 3. Test results

### 3.1 Synthetic classification tests — all pass

`npm run test:units` → **60/60 pass** (13 pre-existing streaming + 47 new playback tests).

| Input | Result |
| --- | --- |
| 1280×720 | `720p` |
| 1920×1080 | `1080p` |
| 2560×1440 | `1440p` |
| 3840×2160 | `2160p` |
| 1080×1920 (portrait) | `1080p` |
| 0×0 / NaN / missing | `Unknown`, `isKnown: false` |
| `4K-HD` claim vs 1920×1080 measurement | `claim-exceeds-measurement`, not accepted as 4K |
| 720p → 1080p ABR observation | `changed: true` |
| Single MP4 + adaptive flag | one option, no fake `Auto` |
| Two real renditions + adaptive | `Auto` + real options |
| Duplicate 1080p entries | one option, highest bitrate kept |
| Quality switch at 1234 s | position 1234 s preserved |

These are **classification tests, not playback tests**. They prove the logic refuses to invent resolution; they do not prove that a 4K file plays.

### 3.2 Real authorized-media probe

`ffprobe` was run against reachable verified catalog sources (read-only metadata; no download or proxy):

| Title | Publisher label | Actual video | Actual bitrate | Result |
| --- | --- | --- | --- | --- |
| `m-45745` | `standard` | 564×240 H.264 | ~504 kbps | SD |
| `m-15856` | `high` | 640×480 H.264 | ~1.44 Mbps | SD |
| `m-20246` | `standard` | 640×480 H.264 | ~698 kbps | SD |

Three other archive.org URLs timed out during the probe. **No reachable verified source was HD or above.** The `high`/`standard` labels are publisher categories, not resolution evidence.

### 3.3 Player architecture reality

- The catalog contains 26 verified sources, all `video/mp4`, each with **one** audio track.
- No HLS manifest, no DASH manifest, no multi-rendition source.
- Therefore: no real quality ladder, no ABR, no audio switching, and no 2K/4K source to test.
- The accessible, already-working player remains native MP4 with subtitles, resume and source selection.

### 3.4 Accessibility and performance

- Accessibility audit: **17/17 groups, 0 issues**.
- Performance audit: home 621/622 images lazy, CLS 0; browse LCP **12.6 s desktop / 5.8 s mobile** because of the ~30.6 MB `browse/all.json`. This is unrelated to video quality but is the largest user-visible performance problem.

---

## 4. Native 4K vs upscaled 4K — what CINEMAX can and cannot prove

`video.videoWidth` / `video.videoHeight` report the **decoded output**, not the provenance of the master. Consequences:

- A 1080p master delivered as a 2160p encode reports 2160p. The browser cannot tell it was upscaled.
- A 4K master delivered at 1080p reports 1080p; that is a quality choice, not proof the master is only HD.
- Therefore the utility never uses the phrase “native 4K”. It reports `2160p` / `verified-matching` only when the claim and measurement agree.
- If the label says 4K but the measured short side is 1080, `compareResolutionClaim` returns `claim-exceeds-measurement`, which is a real, testable mismatch.
- To prove native 2K/4K, CINEMAX needs source-master metadata from the rights holder or an `ffprobe` of the authorized master — not a browser dimension check.

**Rule for CINEMAX:** display “2160p delivery” or “2160p measured”; use “native 4K” only with documented master provenance. Never call an upscaled encode “4K original”.

**Naming caveat:** the utility follows the requested UI convention that “2K” means the 1440p/QHD tier. DCI 2K is actually 2048×1080; those dimensions are classified honestly as `1080p` from their nominal tier. Never use “2K” to make a 1080p file look larger.

---

## 5. What still needs licensed 2K/4K sources

To complete real 720p/1080p/1440p/2160p playback testing, CINEMAX needs all of the following:

1. **Authorized media** with rights that permit streaming and, if applicable, transcoding.
2. **Real renditions/manifests**:
   - HLS: master playlist with variant streams, `RESOLUTION` and `BANDWIDTH`.
   - DASH: MPD with `Representation` width/height/bandwidth.
   - Or separate MP4 files at 720p/1080p/1440p/2160p.
3. **CORS + HTTP Range** support from the host.
4. **Codec confirmation** per rendition (H.264/HEVC/VP9/AV1) and browser support checks.
5. **Enough bandwidth/hosting** for 4K. GitHub Pages is not suitable for multi-gigabyte 4K assets; use an authorized external host. Do not add paid hosting.
6. **For native claims:** master/scan documentation from the rights holder.

Suitable **test-only** material includes openly licensed films such as Blender open movies, but only if the specific file's licence permits the intended use. They are useful for local verification, not necessarily for deployment.

Current CINEMAX sources are public-domain/CC archive.org files; their actual dimensions are SD. That is lawful but does not meet HD/4K requirements.

---

## 6. Lawful upgrade path (recommended order)

1. **Keep honest labels now.** Display measured `SD` for current sources; never surface `standard/high` as HD.
2. **Integrate measured resolution** into the player (`resolutionFromVideoElement` on `loadedmetadata` and `resize`). Small, safe, immediately useful.
3. **Add an optional rendition model** to source data only when a real manifest/file set exists: `{ id, width, height, bitrate, codec, url }`. No invented entries.
4. **When an authorized HLS source appears**, add hls.js (Apache-2.0) and map `hls.levels` to `buildQualityOptions`; set `hls.currentLevel = -1` for Auto, or the chosen level for manual quality. Re-seek with `positionAfterQualitySwitch`.
5. **When an authorized DASH source appears**, evaluate Shaka (Apache-2.0) first; it covers DASH+HLS with one dependency. Do not add both hls.js and Shaka without a concrete need.
6. **Audio switching** is blocked by data, not UI: add per-track URLs or HLS audio-rendition IDs before exposing a selector.
7. **Do not add AI upscaling** to the phone player. Browser upscalers are heavy, battery-expensive, and cannot create true detail; they also invite “fake 4K” claims. If ever evaluated, keep it optional, off by default, and label it as enhancement, never as source resolution.
8. **Fix browse payload** separately; 12.6 s LCP is a bigger UX loss than the absence of a 4K badge.

---

## 7. Free-only compliance

- All 10 recommended projects are Apache-2.0, MIT, BSD, or LGPL-licensed.
- No paid API, paid video host, paid subtitle service, paid analytics, or credit-card trial is introduced.
- FFmpeg is LGPL-2.1-or-later in its default form; enabling GPL components (e.g. some x264 builds) changes distribution obligations. CINEMAX only needs **ffprobe metadata** today, so no GPL binary needs to be shipped.
- Native browser playback, hls.js, Shaka, dash.js, mp4box.js and MediaInfo.js can all run client-side without a server bill.
- Large 4K hosting is the only real cost risk; it must be solved with authorized free hosting or not at all.

---

## 8. Final status

| Item | Status |
| --- | --- |
| Real-resolution detection utility | **Implemented + tested** |
| Claim-vs-measurement (“4K label on 1080”) | **Implemented + tested** |
| ABR change tracking | **Implemented + tested** |
| Quality option construction / fake-ladder prevention | **Implemented + tested** |
| Position preservation across quality switch | **Implemented + tested** |
| Quality UI in CINEMAX player | **Not integrated** — no real ladder exists |
| HLS / DASH playback | **Not integrated** — no authorized manifest exists |
| 720p/1080p/1440p/2160p playback | **Not tested** — no licensed HD/4K source available |
| Current verified catalog resolution | **SD (564×240 / 640×480 sampled)** |
| Native-vs-upscaled proof | **Not possible from browser APIs; documented** |
| Paid services added | **None** |

---

## Update — verified HD/4K candidates (2026-12-05 17:00 UTC)

| Candidate | Measured | Codec / audio | Browser | Status |
|---|---|---|---|---|
| Big Buck Bunny 1080p `.ia.mp4` | 1920×1080, 24 fps, 4.33 Mbps | H.264 / AAC stereo | Played | `NEEDS_HUMAN_REVIEW` — mirror provenance |
| Big Buck Bunny 2160p `.ia.mp4` | 3840×2160, 60 fps, 8.00 Mbps | H.264 / AAC stereo | Played | `NEEDS_HUMAN_REVIEW` — mirror provenance |
| Sintel 1080p MKV | 1920×818, 24 fps, 10.56 Mbps | H.264 / AC-3 5.1 | Video played; audio unsupported | `AUTHORIZED_SOURCE_NEEDS_TECHNICAL_TEST` |
| Tears of Steel “1080p” MP4 | 864×360, 24 fps, 0.70 Mbps | H.264 | Error 4 | `BROKEN_SOURCE` — mislabeled |
| Sintel “1080p” MP4 (IA) | 1126×480, 24 fps, 0.68 Mbps | H.264 / AAC stereo | Not retested | `DO_NOT_IMPORT_AS_HD` |

The 1080p/2160p Big Buck Bunny files are real measured renditions, not filename guesses. They remain outside the catalogue because the Internet Archive item has no item-level licence metadata, even though the underlying Blender work is CC BY 3.0. No 1440p or HLS/DASH source was found. See `AGENT2_TECHNICAL_PLAYBACK_REPORT.md` for the raw measurements and browser output.
