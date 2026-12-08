# Security review

## Scope
The 14 supplied repositories and 91 discovered repositories, plus the six new
web integration modules.

## Findings by category

### 1. No code copied from copyleft or unlicensed projects
- GPL/AGPL projects (zenshin, animdl, MALSync, miru-app, seanime, Manga, …) are
  **REFERENCE_ONLY**. No GPL/AGPL source was copied; adapters are original.
- Projects with **no licence file** (animos, AniCh) or **NOASSERTION**
  (Waifu2x-Extension-GUI, mpv, HandBrake) were **not copied**.
- This avoids both copyleft contamination and unlicensed-code risk.

### 2. Unauthorized-extraction projects rejected
- `yt-dlp`, `youtube-dl`, and any scraper that extracts protected/hidden stream
  URLs are **REJECT**. CINEMAX will not add hidden endpoint extraction, DRM
  bypass, or Cloudflare/X-Frame-Options circumvention.

### 3. Adult-content exclusion
- AniWorld-Downloader and the anime downloader ecosystem ship adult providers.
  All such providers/categories stay **disabled and excluded**; the policy is not
  enabled by any upstream update (it lives in CINEMAX, not in an upstream default).

### 4. Credentials
- No new credentials introduced. TMDB/NexStream keys remain out of the bundle
  (existing pattern). Worker secrets stay in the worker environment.
- `no-secrets` test still passes (62-test suite green).

### 5. Untrusted input handling (new modules)
- Subtitle parser validates timing, skips malformed blocks, detects NUL bytes and
  ASS input; it does **not** execute or render raw HTML from subtitle text.
- FFprobe parser only reads typed numeric/string fields; no `eval`.
- Source registry validates URLs are `http(s)` and status is a known enum.
- Failure classification is pure string inspection; no network.

### 6. Supply chain
- **Zero new runtime dependencies** were added to `package.json`. The adapter
  layer uses only language/runtime primitives. This is the smallest possible
  attack surface for the web app.

## Residual risks
- Worker tools (FFmpeg, upscalers, ASR) run outside Pages; their output must be
  validated by `parseFfprobe` / `validateWebVtt` before ingestion (already
  enforced by the schemas).
- The catalogue is metadata only; no copyrighted media is hosted by CINEMAX.
