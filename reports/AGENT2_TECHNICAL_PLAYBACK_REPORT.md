# Agent 2 — Technical Playback Report

Generated: 2026-12-05<br>
Environment: Termux/Android, Chromium via Playwright, FFprobe 8.x<br>
Machine-readable measurements: `data-sources/agent2/technical-playback.json`

## Method

For each candidate:

1. **FFprobe** the exact remote URL with a timeout and HTTP range reads. Record codec, actual width/height, frame rate, bit rate, duration, audio codec/channels.
2. **HTTP HEAD/Range** check: status, content type, `Accept-Ranges`, `Access-Control-Allow-Origin`.
3. **Chromium test**: create a real `<video>`, set the URL, wait for `loadedmetadata`/`canplay`, call `play()`, then read `videoWidth`, `videoHeight`, `duration`, `readyState`, `error`, and `currentTime`.
4. Classify resolution only from measured dimensions. Filenames and catalogue labels are ignored.

“Native” below means **the delivered file's measured dimensions**. It does not prove the original master was rendered at that resolution; a file can be upscaled before delivery. No claim of “true 4K master” is made.

## Results

### Existing catalogue samples

| Title | URL label | Measured | Codec | Frame rate | Audio | Result |
|---|---|---|---:|---|---:|---|---|
| Sintel (`m-45745`) | standard | 564×240 | H.264 | 24 | Present (not remeasured) | SD |
| House on Haunted Hill (`m-15856`) | high | 640×480 | H.264 | 29.97 | Present (not remeasured) | SD |
| The Stranger (`m-20246`) | standard | 640×480 | H.264 | — | — | SD (earlier probe; retry timed out) |

The word “high” on the House on Haunted Hill source does not make it HD. Its actual delivery is 640×480.

### New candidates

| Candidate | Measured | Codec | Frame rate | Bitrate | Duration | Audio | Browser |
|---|---|---|---:|---:|---:|---|---|
| Big Buck Bunny 1080p `.ia.mp4` | **1920×1080** | H.264 | 24 | 4.33 Mbps | 596.458 s | AAC stereo | Played; `readyState` 3 |
| Big Buck Bunny 2160p `.ia.mp4` | **3840×2160** | H.264 | 60 | 8.00 Mbps | 634.566 s | AAC stereo | Played; `readyState` 3 |
| Sintel 1080p `.mkv` | **1920×818** | H.264 | 24 | 10.56 Mbps | 888.032 s | AC-3 5.1, 640 kbps | Video played; audio not decodable in Chromium |
| Sintel “1080p” MP4 (IA) | **1126×480** | H.264 | 24 | 0.68 Mbps | 888.032 s | AAC stereo | Not retested |
| Tears of Steel “1080p” MP4 (IA) | **864×360** | H.264 | 24 | 0.70 Mbps | 734.121 s | Not verified | Error 4 (`MEDIA_ERR_SRC_NOT_SUPPORTED`) |

### Browser test output

```text
BBB 1080p AAC {"played":true,"duration":596.458333,"width":1920,"height":1080,
               "readyState":3,"networkState":2,"error":null,"currentTime":0.694438}
BBB 4K AAC   {"played":true,"duration":634.566333,"width":3840,"height":2160,
               "readyState":3,"networkState":2,"error":null,"currentTime":0.687434}
Sintel MKV   {"played":true,"duration":888.032,"width":1920,"height":818,
               "readyState":3,"networkState":2,"error":null}
Tears 1080p  {"played":"blocked:NotSupportedError","duration":null,"width":0,
               "height":0,"readyState":0,"error":4}
```

Sintel's video track playing is not enough. The **AC-3 5.1 audio** is unsupported by the test Chromium. That is why its status is `AUTHORIZED_SOURCE_NEEDS_TECHNICAL_TEST`, not playable.

## HTTP delivery

| Source | Status | Content-Type | Range | CORS |
|---|---|---|---|---|
| BBB 1080p IA `.ia.mp4` | 302 → 206 | video/mp4 | bytes | `*` |
| BBB 2160p IA `.ia.mp4` | 302 → 206 | video/mp4 | bytes | `*` |
| Sintel 1080p Blender `.mkv` | 206 | application/octet-stream | bytes | not sent |
| Tears 1080p IA MP4 | 302 → 206 | video/mp4 | bytes | `*` |

The Sintel MKV is served as `application/octet-stream`, but Chromium still plays it when loaded as a video source. The AC-3 audio remains the blocker. Archive links redirect to a storage node and support byte ranges.

## Resolution classification correction

A real technical bug was found and fixed during this audit. The original classifier used only the short side, so a cinematic **1920×818** frame was labelled 720p. The corrected aspect-aware classifier returns:

| Dimensions | Tier | Reason |
|---|---|---|
| 1920×818 | 1080p | 1920 long side, 818 short side; scope frame |
| 2560×1080 | 1080p | ultrawide 1080p, not 1440p |
| 3840×1600 | 2160p | 4K ultrawide |
| 720×480 | SD | both sides below HD thresholds |
| 1080×1920 | 1080p | portrait is classified symmetrically |

This matters because the interface now displays measured values. Without the fix, a genuine 1080p scope file would have been understated.

## Playback engine verification

The production build was served locally and tested with Playwright.

| Check | Result |
|---|---|
| Measured resolution rendered | SD (564×240) |
| Unknown dimensions remain “Unknown” | Pass |
| Resume at 2:00 | Pass |
| Start over seeks to 0 | Pass |
| Start over clears saved progress | Pass |
| Arabic subtitle visible | Pass |
| Arabic subtitle RTL | Pass |
| Audio availability explained | Pass |
| No fake audio selector | Pass |
| No unsupported quality selector | Pass |
| Media failure shows alert | Pass |
| No unexpected console errors | Pass |

**15/15 browser checks passed.** Unit tests **61/61**, accessibility **17/17 groups / 0 issues**, production build passed.

## What is not implemented, and why

| Feature | Status | Reason |
|---|---|---|
| 720p/1080p/1440p/2160p menu | Not shown | No verified rendition ladder in the catalogue |
| Audio track switcher | Not shown | Every existing source publishes one audio track and no per-track URL |
| HLS | Not used | No authorised manifest source found |
| DASH | Not used | No authorised manifest source found |
| ABR | Not used | No multi-rendition source |
| Next/previous episode | Hidden | Episode rows have no verified video sources |
| Autoplay next | Not enabled | No verified next episode and no user-permission flow |
| Native-vs-upscaled master proof | Limited | Browser dimensions prove delivery, not the source master |
| 1440p source | None found | No authorised directly streamable 1440p candidate |

## Conclusion

The playback engine now reports reality instead of labels. It can correctly show SD, 1080p-class scope, and 2160p dimensions when they are measured. It does not invent a quality menu, audio menu, or episode control.

The technical evidence for HD/4K exists: Big Buck Bunny is available as measured 1920×1080 and 3840×2160 H.264/AAC files that Chromium plays. Those files are **not imported**, because the mirror's exact-file provenance and item-level licence metadata still need review. This is the honest boundary between “technically works” and “authorised for CINEMAX”.
