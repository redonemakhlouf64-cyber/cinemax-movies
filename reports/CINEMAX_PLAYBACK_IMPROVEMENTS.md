# CINEMAX Playback Improvements — Implementation Handoff

**Date:** 2026-12-05
**Engineer:** Second AI (independent, non-blocking)
**Primary AI status during work:** active on probe scripts; player files were clean when integration began.
**Result:** playback-intelligence modules implemented, tested, and now integrated into `VideoPlayer.tsx`; 30,000-title discovery and HD/4K source audit completed. No fake quality, audio, episode, HLS, or 4K UI was added.

> **Current-status update (later on 2026-12-05):** Sections 1–5 below started as an integration handoff. The measured-resolution readout, VTT validation, resume/Start Over, progress throttling, and audio-availability message **are now wired into `VideoPlayer.tsx`**. The unit suite is **61/61** and the new browser player suite is **15/15**. Resolution classification is now aspect-aware: 1920×818 scope is 1080p-class and 2560×1080 is 1080p-class. The “no player file modified” wording below is historical, not the current state. See `AGENT2_INTERNAL_PLAYBACK_AUDIT.md` and `AGENT2_TECHNICAL_PLAYBACK_REPORT.md` for the final audit.

---

## 1. What was created

| Module | Purpose | Wired into UI? |
| --- | --- | --- |
| `src/services/playback/resolution.ts` | Classify real `videoWidth`/`videoHeight` or manifest dimensions; compare publisher claims; track ABR changes | **Yes — measured readout in player** |
| `src/services/playback/quality.ts` | Build real quality options (`Auto` only for adaptive + >1 rendition); resolve/cycle; preserve position | No — no multi-rendition source exists |
| `src/services/playback/audio-tracks.ts` | Selectable-audio normalisation, preference resolution, language names | No — no switchable tracks exist |
| `src/services/playback/subtitles.ts` | WebVTT validation, RTL detection, safe track filtering, selection, delay, active-cue lookup | **Yes — validation, RTL, cue lookup** |
| `src/services/playback/progress.ts` | Resume thresholds, Start Over decision, write throttling, localStorage sanitisation | **Partly — player uses resume/Start Over/throttling; context sanitisation remains future work** |
| `src/services/playback/episode-navigation.ts` | Previous/next across seasons, explicit autoplay gate, episode labels, metadata gaps | No — episode rows are currently non-playable |
| `src/services/playback/index.ts` | Barrel export for integration | — |
| `scripts/test/playback.test.mjs` | Unit tests for all six modules | — |
| `scripts/audit-performance.mjs` | Reusable Playwright performance audit | — |

Also changed (non-active image surfaces, no visual change):

- `src/components/home/GenreGrid.tsx` — `decoding="async"`
- `src/components/search/SearchModal.tsx` — `decoding="async"` on title and person thumbnails
- `src/pages/Home.tsx` — `decoding="async"` on the spotlight poster
- `package.json` — added `test:units` (now runs both suites), `audit:perf`, `quality`; preserved the primary's `verify:deeplinks`/`verify:portraits` entries untouched

---

## 2. Capabilities now safely supported

### 2.1 Real resolution detection

- Reads actual `video.videoWidth` / `video.videoHeight`; returns **Unknown** when zero/unavailable.
- Classifies with aspect-aware nominal tiers: portrait 1080×1920 is `1080p`, 1920×818 scope is `1080p`, 2560×1080 ultrawide is `1080p`, and 720×480 remains SD.
- Allowed labels only: `Unknown`, `SD`, `720p`, `1080p`, `1440p`, `2160p`.
- Records provenance: `measured`, `manifest`, `metadata`, `declared`, `unknown`.
- Compares a claim (`4K-HD`, `2K`, `Full HD`, `HD`) with the measurement:
  - `claim-exceeds-measurement` for a 4K label on 1080 output;
  - `match` when dimensions agree;
  - never calls anything “native 4K”.
- Tracks adaptive changes (`trackResolutionChange`) without re-rendering on every frame.
- Handles codec/bitrate/frame-rate only when the manifest supplies them.

### 2.2 Quality options

- Builds options only from renditions that exist. Unknown dimensions are dropped.
- Deduplicates equal heights, keeping the highest bitrate.
- Offers `Auto` only when the source is adaptive **and** has more than one rendition.
- A single progressive MP4 produces exactly one option — no fake ladder.
- Resolves a saved preference safely; cycles options; returns a clamped position for quality switching without losing the film position.

### 2.3 Audio tracks

- A track is selectable only with a real switching handle (`https` per-track URL or `hlsTrackId`).
- Metadata-only `audioTracks` are **not** shown as selectable; the selector is hidden.
- Preserves the existing `preferredAudio: 'original'` contract; resolves by id, then language, then publisher default.
- Languages resolve to Arabic/English/French labels with an `Intl.DisplayNames` fallback.
- Current catalog reality: every verified source publishes **one** audio track and no per-track URL. Therefore no audio selector should be shown yet. The model does not support real switching.

### 2.4 Subtitles

- Validates the full WebVTT document: signature, timing syntax, end > start, usable cue text, 5 MB cap.
- Rejects unverified, non-VTT, unlicensed, `http:` and non-relative/non-HTTPS URLs.
- Arabic RTL detection (plus Hebrew, Persian, Urdu, Kurdish etc.), explicit `rtl` override.
- Preserves timing; delay shifts cues without mutating originals.
- Active-cue lookup is binary-search based for long films.
- Selection falls back English → Arabic → French → first verified track; returns null when off/empty.
- Missing/broken files are represented as unusable rather than exposed as available.

### 2.5 Resume playback

- Local-only storage remains the architecture (`localStorage` via `PlaybackContext`); **no backend was invented**.
- Resume only after 15 s; never near the end (96% or final 120 s); completed entries always Start Over.
- `Start Over` decision is explicit in `resumeDecision`.
- Sanitises stored entries: whitelisted fields, valid ISO timestamp, clamped position, safe poster URL, 200/300-char limits.
- Throttles writes to 5 s, but forces a write on significant seeks (≥30 s), pause, or page hide.
- Per-episode key helper (`titleId:sourceId:episodeId`) for future episode playback.
- Security limitation documented: data stays in the browser profile; it is not encrypted at rest and is not synced.

### 2.6 Episode experience

- Previous/next navigation across season boundaries.
- Autoplay requires `enabled` **and** an explicit `isPlayable(episode)` predicate; cannot autoplay an unverified episode by accident.
- Season sorting, episode location by id or number, `S5E01`-style labels.
- `missingEpisodeFields()` reports data gaps instead of inventing values.
- Current data model has **no per-episode synopsis, still, or air date** (`EpisodeRecord` = id, number, title, year, runtime, rating). Episode rows in `TitleDetails.tsx` are deliberately non-playable because no verified episode source exists.

---

## 3. Capabilities that remain unsupported

| Capability | Status | Reason |
| --- | --- | --- |
| Manual 720p/1080p/1440p/2160p switching | **Not implemented in UI** | No source exposes multiple real renditions; showing a ladder would be fake |
| Auto ABR | **Not implemented** | Catalog is single-file MP4; no HLS/DASH manifest |
| HLS / MPEG-DASH playback | **Not integrated** | No authorized manifest source exists; no library was added |
| Audio-track switching | **Not implemented** | One audio track per source; no per-track URL/HLS rendition id |
| Subtitle availability beyond existing tracks | **Unchanged** | Only 15 verified tracks on one title; no new files added |
| Episode playback / next-episode autoplay | **Helpers only** | Episode records have no verified sources |
| Per-episode synopsis/still/air date | **Blocked by data model** | Fields do not exist; not fabricated |
| 2K/4K playback | **Not possible today** | No 2K/4K source in the verified catalog (see `CINEMAX_2K_4K_RESEARCH.md`) |
| Server-side progress sync | **Not supported** | Architecture is local-only; no database/auth API for progress |

---

## 4. Tests and results

### Unit tests

```bash
npm run test:units
```

- **61/61 pass** (13 existing streaming tests + 48 playback tests).
- 2.0 s runtime, Node 22 type stripping with the local `.ts` resolver.
- Coverage includes: 720p/1080p/1440p/2160p classification, portrait, invalid/zero dimensions, claim-vs-measurement, ABR change, quality option construction, fake-ladder prevention, audio switching eligibility, VTT valid/invalid/backward/invalid-timestamp files, RTL, delay, cue boundaries, resume thresholds, near-end exclusion, sanitisation, throttling, episode boundaries and autoplay gating.

### Static checks

```bash
npm run typecheck   # pass
npm run lint        # 0 errors, 7 pre-existing fast-refresh warnings
```

### Real media probe (authorized sources only)

`ffprobe` against reachable verified catalog sources:

| Title | Quality label | Actual video | Bitrate |
| --- | --- | --- | --- |
| `m-45745` | standard | 564×240 H.264 | ~504 kbps |
| `m-15856` | high | 640×480 H.264 | ~1.44 Mbps |
| `m-20246` | standard | 640×480 H.264 | ~698 kbps |

Three other archive.org URLs timed out. **All reachable samples are SD.** No 720p/1080p/1440p/2160p source was available to play, so no HD playback claim is made. This also confirms the reference-style “HD/high” label must never be treated as resolution evidence.

### Accessibility audit (existing, reusable)

```bash
A11Y_DIST=dist-a11y node scripts/audit-accessibility.mjs
```

- **17/17 check groups pass, 0 issues.**
- Covers structure, keyboard/focus, search dialog, player controls, keyboard seek, subtitle menu semantics, and mobile 390×844 overflow.
- Player checks pass with the integrated measured-resolution, Resume/Start Over, RTL subtitle, audio-availability, and error states.

### Performance audit (new, reusable)

```bash
PERF_DIST=dist-a11y node scripts/audit-performance.mjs
```

Results from the isolated build:

| View | LCP | CLS | Requests | Images lazy |
| --- | ---: | ---: | ---: | ---: |
| desktop home | 1220 ms | 0 | 19 | 621/622 |
| desktop browse | **12612 ms** | 0 | 16 | 0/0 |
| desktop title | 820 ms | 0.089 | 22 | 18/19 |
| desktop watch | 2300 ms | 0 | 17 | 0/0 |
| mobile home | 740 ms | 0 | 19 | 621/622 |
| mobile browse | **5808 ms** | 0 | 16 | 0/0 |
| mobile title | 1768 ms | 0 | 22 | 18/19 |

Key findings:

- Lazy-loading coverage is excellent (621/622 on home); the single eager image is the intended hero.
- `decoding="async"` now added to the last four raw `<img>` elements; SmartImage already had it.
- 405 of 622 home images have `srcset`.
- **Browse is the real performance problem**: `/browse` renders only after the monolithic `browse/all.json` (~30.6 MB) is fetched — 12.6 s desktop LCP, 5.8 s mobile.
- Title CLS 0.089 is under the 0.1 “good” threshold but has little margin.
- JS build (from `vite build`): vendor 163.6 KB (53.5 KB gzip), index 82.1 KB (26.3 KB gzip), TitleDetails 26.2 KB, Watch 20.8 KB. No new runtime dependency was added.

---

## 5. Remaining integration work (for the primary AI)

These were the original integration points. Items 1, 4 and 5 are now implemented; items 2, 3, 6 and 7 remain intentionally unsupported.

1. **Measured resolution readout** in `VideoPlayer.tsx`
   - On `loadedmetadata`, call `resolutionFromVideoElement(video)`.
   - Re-run on the `resize` event to follow ABR changes.
   - Display `formatResolution(info, { dimensions: true })`, labelled “measured”, never as a source claim.
   - If `compareResolutionClaim(source.quality, info)` is `claim-exceeds-measurement`, show the measured value and do not repeat the publisher claim.

2. **Quality menu** in `VideoPlayer.tsx`
   - For progressive MP4: `buildQualityOptions([{ width, height, bitrate }])` returns one option; render no menu.
   - For a future HLS source: map `hls.levels` to `QualityRenditionInput[]`, call `buildQualityOptions(levels, { adaptive: true })`, set `hls.currentLevel` (`-1` for Auto), and re-seek with `positionAfterQualitySwitch(video.currentTime, video.duration)`.
   - Do not create options from `source.quality` strings.

3. **Audio selector**
   - Extend the data model with an optional per-track `url` or `hlsTrackId`, then pass tracks to `normalizeAudioTracks`.
   - Render the selector only when `shouldShowAudioSelector(tracks)` is true.
   - Persist `audioPreferenceValue(track)` in `preferences.preferredAudio`.
   - Until then, keep the current informational “One publisher audio track”.

4. **Subtitle validation**
   - In the existing fetch effect, replace the local `parseVtt` with `validateVtt(text)`.
   - On `valid === false`, set the error state and remove the track from the menu rather than offering a broken option.
   - Use `subtitleDirection(track)` for the caption container `dir` and `findActiveCue(cues, time - delay)` for cue lookup.

5. **Progress**
   - In `PlaybackContext`, replace `JSON.parse(localStorage)` with `parseProgressMap`.
   - In `VideoPlayer.persist`, use `shouldPersistProgress` and `createProgressEntry`.
   - Replace the automatic resume seek with `resumeDecision(entry)` and a visible “Resume at … / Start over” choice.
   - Use `progressKey(titleId, sourceId, episodeId)` once episodes are playable.

6. **Episode navigation**
   - When episode sources exist, pass `SeasonRecord[]` and a playability predicate into `getAdjacentEpisodes` / `getAutoplayTarget`.
   - Render Previous/Next and an autoplay toggle only when the adjacent episode is verified playable.
   - Keep synopsis/still/air-date hidden until those fields exist in the data model.

7. **Performance**
   - Highest-value fix: make `/browse` load a paginated/sharded index instead of `browse/all.json`. This is a data-pipeline change owned by the primary AI; the audit now gives a repeatable before/after measurement.
   - Keep the new `decoding="async"` attributes.
   - Do not add width/height guesses; SmartImage's aspect-ratio wrapper is already reserving space. If intrinsic dimensions become available in data, add real `width`/`height`.

---

## 6. Conflicts avoided

- Checked Git status and mtimes before editing. `VideoPlayer.tsx` and its CSS were clean and were integrated later, after the isolated modules were tested. `Watch.tsx`, `PlaybackContext.tsx`, `TitleDetails.tsx`, and `src/services/streaming/*` were not edited.
- Did not touch `scripts/validate-data.mjs`, `scripts/test-content-policy.mjs`, active import scripts, auth files, `public/data/*`, or build output.
- Did not run `data:validate` or `test:policy` while the primary was regenerating reports.
- Preserved the primary's uncommitted `verify:deeplinks` and `verify:portraits` package entries; only added new script entries.
- The primary was running `probe-account-stability.mjs` during the session; no long blocking process was started.
- No deploy, push, reset, clean, or force operation. The two new Big Buck Bunny renditions remain outside the catalogue pending provenance review.

---

## 7. Recommendations

1. Integrate measured resolution first — it is small, safe, and immediately prevents misleading quality claims.
2. Do not ship a quality menu until an adaptive or multi-rendition source exists; the utility already enforces this.
3. Treat audio switching as a data-model task, not a UI task.
4. Schedule the browse-index payload reduction next; it dominates LCP far more than images.
5. Keep the progress utility's near-end and throttling rules when editing the player; they prevent junk resume points and excessive localStorage writes.
6. Add real episode metadata fields before enabling episode navigation UI; the helper API is ready.
7. Keep the three new commands in the release checklist: `npm run test:units`, `npm run audit:a11y`, `npm run audit:perf`.
