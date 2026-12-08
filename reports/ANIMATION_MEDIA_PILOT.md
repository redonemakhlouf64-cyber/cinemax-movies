# Animation media pilot — 20 real assets

Generated: 2026-12-08

## Result

**20 of 20 selected animation assets are integrated into CINEMAX and were
played in a real Chromium session.** Each title loads from its production
`/watch/{titleId}` route, the native `<video>` player opens, the play button
starts playback, the decoded video dimensions are non-zero, `currentTime`
advances, and the decoded duration matches the provider metadata.

This is playback of real files, not candidate links or iframe shells. It is
**not** a claim of rehosting, upload or full-file SHA-256 acquisition.

## Selected assets

| # | Title | Title ID | Provider item | Bytes | Dimensions | Duration |
| ---: | --- | --- | --- | ---: | --- | ---: |
| 1 | Superman (The Mad Scientist) | `m-95414` | `superman-the-complete-collection-fleischerfamous-studios` | 59,795,507 | 640x480 | 620.76s |
| 2 | The Mechanical Monsters | `m-71129` | same item | 58,294,982 | 640x480 | 611.28s |
| 3 | Billion Dollar Limited | `m-145931` | same item | 48,936,319 | 640x480 | 512.92s |
| 4 | The Arctic Giant | `m-145961` | same item | 49,370,588 | 640x480 | 513.68s |
| 5 | The Bulleteers | `m-145963` | same item | 46,347,151 | 640x480 | 480.04s |
| 6 | The Magnetic Telescope | `m-99678` | same item | 44,245,955 | 640x480 | 453.32s |
| 7 | Electric Earthquake | `m-145967` | same item | 49,745,905 | 640x480 | 519.88s |
| 8 | Volcano | `m-145969` | same item | 46,042,028 | 640x480 | 472.60s |
| 9 | Terror on the Midway | `m-145977` | same item | 47,281,325 | 640x480 | 488.40s |
| 10 | Japoteurs | `m-71128` | same item | 52,326,976 | 640x480 | 542.16s |
| 11 | Showdown | `m-146053` | same item | 47,762,681 | 640x480 | 492.16s |
| 12 | Eleventh Hour | `m-146058` | same item | 46,187,102 | 640x480 | 475.68s |
| 13 | Destruction Inc. | `m-146059` | same item | 49,152,552 | 640x480 | 506.56s |
| 14 | The Mummy Strikes | `m-146061` | same item | 45,062,184 | 640x480 | 459.40s |
| 15 | Jungle Drums | `m-146062` | same item | 45,978,060 | 640x480 | 473.12s |
| 16 | The Underground World | `m-146072` | same item | 46,841,880 | 640x480 | 481.28s |
| 17 | Secret Agent | `m-146074` | same item | 44,018,512 | 640x480 | 453.76s |
| 18 | Popeye the Sailor Meets Sindbad the Sailor | `m-67713` | `popeye-the-sailor-meets-sindbad-the-sailor-1936` | 92,350,645 | 552x416 | 993.22s |
| 19 | Aladdin and His Wonderful Lamp | `m-145756` | `aladdin-and-his-wonderful-lamp-1939` | 119,216,335 | 552x416 | 1,277.40s |
| 20 | Minnie the Moocher | `m-85051` | `bb_minnie_the_moocher` | 34,262,668 | 320x240 | 466.49s |

Total: **1,073,219,355 bytes (≈1.07 GB)**, 20 unique MD5 values.

## End-to-end evidence

| Stage | Evidence |
| --- | --- |
| Selection | 20 animation titles added to `config/public-domain-films.json` with unique `sourceId`, IA identifier, exact file name, licence and rights holder |
| Metadata acquisition | `config/media-pilot-evidence.json` records exact provider file, size, MD5, SHA-1, duration, width and height |
| Integrity | Every file has a 32-hex MD5 and 40-hex SHA-1 from the Internet Archive item metadata; all 20 MD5s are unique |
| HTTP availability | 20/20 returned **HTTP 206** with `video/mp4` and a non-empty 2 KiB range (`data:validate`, `test:media`) |
| Player matching | Each `titleId` resolves to its intended source; durations match the provider within tolerance |
| Decoded playback | `reports/animation-pilot-verification.json`: 20/20 `videoWidth > 0`, `videoHeight > 0`, `readyState >= 2`, `currentTime > 0.2` |
| Storage location | Internet Archive; canonical `/download/` URL retained in `evidence.canonicalUrl`, delivery host in `url` |
| Media in Pages repository | 0 large media files under `public/`; `test:media` fails if one appears |

Browser report: `reports/animation-pilot-verification.md`  
Raw browser report: `reports/animation-pilot-verification.json`  
Provider manifest: `config/media-pilot-evidence.json`

## Acquisition and storage limitation

The full download/upload/SHA-256 branch did **not** complete:

- No CINEMAX-owned media bucket or write-authorized upload credential exists in
  this workspace. The authenticated Cloudflare account has only two unrelated
  buckets; bucket creation and CORS changes were refused with HTTP 403, and
  those unrelated buckets were not touched.
- Measured archive.org transfer speed was about **71 KB/s**, so downloading
  1.07 GB would take roughly four hours. Only the ranged playback proof was
  practical in this release.
- Therefore **0 assets are claimed as rehosted/uploaded** and **0 full-file
  SHA-256 hashes are claimed**. `sha256` is explicitly `null` in the manifest,
  and `test:media` fails if a hash is added without the full-file acquisition.

`scripts/ingest-media.mjs` remains the ready pipeline for the missing branch:
full download, size/MD5 verification, MP4 signature, FFprobe, SHA-256,
deduplication, and manifest generation. It requires an approved bucket and a
bandwidth window; it was not used to fabricate success.

## Reproduction

```bash
npm run test:media
npm run data:validate
npm run build
node scripts/verify-animation-pilot.mjs
```

The live-site run uses the same script with `PILOT_ORIGIN` and
`PILOT_BASE_PATH` set to the production Pages origin.
