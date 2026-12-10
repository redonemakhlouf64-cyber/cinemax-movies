# FMoviesite.biz — Technical Research & Streaming Architecture Investigation

**Inspection date:** 2026-12-05 (13:40–13:56 UTC)
**Reference:** `https://fmoviesite.biz/movies/` and the surfaces it links to
**Mission type:** Read-only design and technology research
**Author:** Second AI engineer (CINEMAX)
**Status:** Research only. No CINEMAX application files, data, builds, or deployments were changed.

> **Legal/security boundary:** No protected stream URL, token, cookie, DRM key, or hidden player credential was collected. No video or subtitle file was downloaded. No anti-bot challenge, login, or access control was bypassed. Pages protected by a challenge were recorded as inaccessible.

---

## 1. Website accessibility status

| Surface | Result |
| --- | --- |
| `https://fmoviesite.biz/movies/` | **Accessible.** It is a long SEO landing page, not the catalog. |
| `https://fmoviesite.biz/home-fmovies/` | **Accessible.** Real homepage: hero carousel, rows, cards. |
| `https://fmoviesite.biz/popular-movies/` | **Accessible.** Catalog grid with "load more". |
| Movie detail (`/movies/<slug>-F…S/`) | **Accessible.** Full metadata, related titles, player below the fold. |
| Series detail (`/shows/1396/breaking-bad/`) | **Accessible.** Seasons + episode list. |
| Episode watching page (`/shows/1396-5-1/breaking-bad/watching/`) | **Accessible.** Video.js player + episode list. |
| `fmovies4u.live` detail links | **Not accessible.** Cloudflare "Just a moment…" challenge (`403`, `cf-mitigated: challenge`). Not bypassed. |
| Direct non-browser request from the local machine | **Blocked** by Cloudflare challenge. Browser-based public access worked. |

The `.biz` property and the `.live` property are part of the same mirror network: the SEO page links some titles to `fmovies4u.live`, while the homepage links back to `fmoviesite.biz`. **VERIFIED** from link inspection.

---

## 2. Tools used

| Tool | Status | Use |
| --- | --- | --- |
| Playwright (`playwright-core` 1.65.2) + local Chromium | Already installed | Local probe attempt; blocked by Cloudflare, so not used for content. |
| Cloudflare Browser Rendering ("browser-run") | Available in this environment | Rendered pages, screenshots, DOM element scraping, HTML/metadata extraction. |
| `ffprobe` / `ffmpeg` | Installed | Not used: no authorized media file was available to inspect. |
| `curl` | Installed | Response-header verification (`server: cloudflare`, `cf-mitigated: challenge`). |
| Lighthouse | **Not installed** | Not needed. Not installed to avoid a heavy dependency during active primary work. |
| axe-core | **Not installed** | Recommend adding later as a dev dependency for CINEMAX's own accessibility gate. |
| Wappalyzer | **Not installed** | Replaced by manual fingerprinting of HTML, script names, and DOM classes. |

No unknown binaries or browser extensions were installed.

---

## 3. Technologies identified

| Finding | Confidence | Evidence |
| --- | --- | --- |
| WordPress CMS | **VERIFIED** | `wp-content` paths, WordPress theme asset structure, login form. |
| Elementor page builder | **VERIFIED** | `elementor` marker present in page HTML/assets. |
| jQuery 3.3.1 | **VERIFIED** | `jquery-3.3.1.min.js` in the page. |
| Owl Carousel | **VERIFIED** | `owl-carousel` classes and `owl.js`. |
| SweetAlert2 | **VERIFIED** | `sweetalert2.all.js`. |
| Custom "load more" script | **VERIFIED** | `loadMoreResults.js`. |
| Video.js v8 player | **VERIFIED** | `video-js`, `vjs-v8`, `vjs-tech`, `vjs-control-bar`, `vjs-picture-in-picture-control`; video element id `my-video_html5_api` (Video.js default). |
| Cloudflare CDN/WAF | **VERIFIED** | `server: cloudflare`, challenge headers, `static.cloudflareinsights.com`. |
| Event/beacon analytics | **LIKELY** | Cloudflare Insights script; no analytics vendor confirmed beyond that. |
| TMDB images proxied through WordPress/Jetpack | **VERIFIED** | Images load from `i0.wp.com/www.themoviedb.org/t/p/...`. |
| HLS.js / Dash.js / Shaka | **Not observed** | No markers in rendered HTML or player DOM. Protocol cannot be confirmed without playing. |
| Custom PHP backend / theme ("peliscueva") | **LIKELY** | Theme asset path `wp-content/themes/peliscueva/`; server-rendered pages. |
| Ad/redirect monetisation stack | **VERIFIED presence** | Scripts from ad/push domains (e.g. `acscdn.com`, `invoke.js`/in-page push, `rapidadexchange.com`) plus display ads. Exact networks not enumerated further. |

No framework hydration markers, no React/Vue/Next.js evidence. Navigation is full-page server-rendered links.

---

## 4. Movie catalog interface

**Homepage** (`/home-fmovies/`)

- Full-bleed hero carousel: backdrop image, title, score, year, `HD` badge, synopsis, "Watch Movie" button, carousel dots.
- Header: logo, Home / Movies / TV series / Genres / Anime, search field, "Sign in".
- Rows: "Movies" with tabs **Latest / Popular / Coming Soon**, then further carousels.
- Mobile: hamburger menu, hero, two-column poster grid.

**Catalog** (`/popular-movies/`, `/featured-movies/`, genre pages)

- Uniform card: poster (`w185`), linked title, year, score, `HD`, truncated synopsis.
- No sorting controls, no genre/year/language filter panel on the listing; genres are separate pages reachable from the nav.
- "Load more" / infinite scrolling (`loadMoreResults.js`); no numbered pagination observed.
- Cards are large and readable; the visual hierarchy is title-first with a repeated text title below the poster. Posters are portrait, no backdrop on catalog cards.

**Search** (`/?s=breaking+bad`)

- Server-rendered results page with **Movies / TV series** tabs.
- No instant suggestions or keyboard-navigable result list observed.
- Relevance is weak: a query for "Breaking Bad" returns spin-offs and unrelated titles before the actual series.
- Search input on the homepage is a native `GET` form (`action="/"`, `name="s"`, `type="search"`).

**Genre filters**

- Nav exposes 20 genre pages plus Anime.
- No multi-select filter UI, no year/rating/runtime filter, no saved filters.

---

## 5. Movie detail interface

Observed on `The Man with the Bag (2026)`:

- Poster (`w185`) and large backdrop (`w780`), title and original title.
- Circular score (61%) + five-star row + "(6.1 from 97 users)".
- Runtime (`1h 54m`), year, `HD` badge.
- Synopsis.
- Genre links, country link, director, cast links; collapsible "View more".
- Primary actions: **Watch Movie — QUALITY: 4K-HD** and **Download — QUALITY: 4K-HD** (download points to `/register`).
- **Related Movies** section with poster cards.
- Keyword/SEO tag cloud, comment box, sidebar "Trending Movies".
- No age/content rating, no trailer, no "where to watch legally", no technical media details.

The quality string is a **marketing label on a button**, not a verified stream property.

---

## 6. Video player features

The player is Video.js v8 rendered inline below the detail content. Control bar observed (labels from the rendered player DOM):

| Feature | Observed | Notes |
| --- | --- | --- |
| Play / pause | Yes | Standard Video.js control |
| Timeline / progress bar | Yes | Includes live-specific UI |
| Current time / duration | Yes | Duration shown as `1:51:40` (movie) and `53:20` (episode) |
| Volume / mute | Yes | Vertical/horizontal volume panel |
| Fullscreen | Yes | Standard control |
| Picture-in-Picture | Yes | `vjs-picture-in-picture-control` |
| Playback speed | Yes | `1x` menu |
| Chapters | Button present, menus empty | Video.js default; no chapters supplied |
| Descriptions | Present, "off" | No description track |
| Captions/subtitles | Button present, **hidden**; `textTracks` empty | No tracks supplied for sampled titles |
| Audio Track | Button present, **hidden**; no tracks | No alternate audio |
| Quality / resolution selector | **Absent** | No `vjs-quality-selector` and no quality menu |
| Server/source selector | **Absent** | No alternate servers observed |
| Resume playback | **Not observed** | Fresh page starts at `0:00`; no resume prompt |
| Next / previous episode | **Absent from player** | Navigation is via the episode list below |
| Episode list | Present below the player on series pages | Not inside the player |
| "Skip backward/forward" | Buttons present with broken labels (`vjs-skip-backward-undefined`) | UI bug |
| Live indicator | Shows **"Stream Type LIVE"** and **"Seek to live"** for ordinary VOD | Misconfigured live UI; a UX defect |

The video element is configured with `autoplay`, `preload="none"`, `playsinline`, `tabindex="-1"`, and `role="application"`. `tabindex="-1"` on the media element means keyboard users rely entirely on Video.js's control focus order.

---

## 7. Resolution options observed

| Category | Finding |
| --- | --- |
| **A. Quality label displayed by the site** | `HD` badge on cards/details; **`QUALITY: 4K-HD`** on Watch and Download buttons. |
| **B. Quality verified from an authorized file** | **None.** No authorized file was available; playback was not started. |
| **C. Quality that cannot be verified** | The `4K-HD` claim. The player exposes **no resolution menu**, no level list, and no technical readout. `video.videoWidth`/`videoHeight` were `0` at rest because no media was loaded. |

Conclusion: the site **displays** a 4K label but provides **no way for a viewer to verify it**. There is no 1440p/2K indicator and no selectable 480p/720p/1080p ladder. Treat the label as unverified.

---

## 8. Subtitle languages observed

- The Video.js **Captions** control exists but carries the `vjs-hidden` class; its menu contains only "captions off" and styling/settings options.
- `video.textTracks` was empty on both sampled movie and episode pages.
- **No English, Arabic, or French subtitle tracks were listed** on the sampled titles.
- The caption settings dialog includes Text Color, Opacity, Background, Font Size, Edge Style, Font Family — this is Video.js's built-in styling UI, not evidence that subtitle files exist.
- VTT vs. SRT could not be determined because no track was exposed. **UNKNOWN**, and intentionally not probed further.

This does **not** prove the whole catalog lacks subtitles; it proves the sampled titles exposed none.

---

## 9. Audio options observed

- The Video.js **Audio Track** button exists but is `vjs-hidden`.
- No alternate-language audio menu items were present.
- No audio language labels were visible.
- Therefore: **no audio-track selection was available on the sampled titles**, even though the player library supports it.

---

## 10. Series and episode features

Observed on `Breaking Bad`:

- Series detail shows series-level score, year, runtime, synopsis, genres, cast, backdrop, poster.
- **Season selector:** Season 0 through Season 5.
- **Episode list:** label `5x1`, episode title, air date; thumbnail placeholder.
- Episode page (`/shows/1396-5-1/breaking-bad/watching/`) uses the series synopsis and series score; it does **not** show an episode-specific description.
- Episode title/year/runtime are shown in the page title and meta, but the body reuses series copy.
- No per-episode artwork beyond the lazy placeholder.
- No "next episode" or "previous episode" button in the player; no autoplay-next.
- Episode completeness is good for the sampled series (full 16-episode season), but the metadata model is series-reused rather than episode-specific.

CINEMAX's existing episode model is stronger here: it stores episode title, year, runtime, rating, and an explicit "unavailable" state.

---

## 11. Mobile experience

- **Responsive:** yes. Desktop nav collapses to a hamburger at 390 px.
- Hero carousel scales correctly; poster + metadata stack on detail pages.
- Catalog cards render two per row; text remains legible.
- Player is 16:9 and full-width.
- Touch targets (Watch/Download, hamburger) are large.
- **Defects:** an unsolicited chat/notification pop-up overlays the logo and header on load; display ads (AliExpress, betting/prize creatives) sit beside and below the player; the fake "Seek to live" UI appears on mobile too.
- No horizontal scrolling was visible in the sampled 390×844 captures. (Exact pixel overflow not measured because instrumentation is blocked by Cloudflare.)

Overall mobile layout is conventional and competent; the monetisation overlays are the main UX problem.

---

## 12. Security concerns

1. **Unauthorised distribution.** The site openly advertises copyrighted films and series, with mirror domains (`.biz`, `.live`, `.net` references). None of its media, links, or metadata should be imported.
2. **Ad/redirect surface.** Rendered pages load scripts from multiple ad/push domains. Observed creatives include fake prize/betting ads and a chat-style pop-up ("…I try jerkmatte, it's FREE!"). These are classic malvertising/social-engineering patterns.
3. **Registration/download gate.** "Download Quality: 4K-HD" leads to `/register`; account creation is not required to watch but is used to capture users.
4. **Quality deception.** `4K-HD` claims are unverifiable and technically implausible for several 2026 titles.
5. **Anti-bot enforcement.** Cloudflare challenge blocks non-browser clients; this is a access-control mechanism and must not be circumvented.
6. **Third-party media hosts.** Streams are served from infrastructure outside the visible site. No URL was recorded, and none should be reused.
7. **SEO/keyword spam.** Keyword clouds and duplicated titles indicate search-engine manipulation rather than editorial metadata.

CINEMAX policy v2.1 is correct to require independent authorization, verified evidence, and native playback only. Nothing from this reference site meets that bar.

---

## 13. Unverified assumptions

- **Actual playback resolution** — not measured. The label is not evidence.
- **Streaming protocol** (MP4 vs HLS/DASH) — Video.js can use any; no HLS.js/Dash.js markers were in the HTML, but a player plugin could load dynamically.
- **Subtitle availability across the catalogue** — only two titles were sampled; both had zero tracks.
- **Audio-track availability across the catalogue** — same limitation.
- **Resume behaviour** — no resume was observed, but a cookie/localStorage flow cannot be ruled out without playing and reloading.
- **Video host/CDN identity** — deliberately not inspected.
- **Exact WordPress plugin list** — only Elementor, Jetpack image proxy, Owl, SweetAlert2, and the load-more script were confirmed.
- **Whether the `.live` and `.biz` catalogs are identical** — `.live` detail pages were challenge-protected.

---

## 14. Free / open-source alternatives

| Need | Recommended free option | Licence / note |
| --- | --- | --- |
| Player shell | **Video.js** | Apache-2.0. Mature, accessible defaults, captions/quality plugin ecosystem. |
| Lightweight player | **Plyr** | MIT. Good UI, but fewer plugin options for quality/audio. |
| HLS playback + quality levels | **hls.js** | Apache-2.0. Exposes `levels` for real resolution selection. |
| DASH playback | **dash.js** or **Shaka Player** | BSD-3 / Apache-2.0. Only needed if CINEMAX ever has authorized DASH sources. |
| Quality menu | `videojs-contrib-quality-levels` + a selector plugin | Verify each plugin's licence before adoption; hls.js levels are simpler. |
| Subtitles | Native **WebVTT `<track>`** | Browser standard; no dependency. Convert SRT→VTT with **FFmpeg** or **Subtitle Edit** (GPL) for authorized files. |
| Subtitle source | **OpenSubtitles API** (free key, rate-limited) or licensed transcripts | Must comply with terms and the subtitle's own licence; do not ingest unlicensed files. |
| Metadata | **TMDB API** (free non-commercial tier, attribution required) | Already the visual source used by the reference; supports `ar`, `en`, `fr` translations. |
| Supplementary metadata | **Wikidata** (CC0), **OMDb** (free key tier) | Use for IDs/cross-checks, not bulk copying. |
| Image optimisation | **sharp/libvips** at build time, `<picture>` + AVIF/WebP | Open source; no runtime service required. |
| Accessibility QA | **axe-core** (MPL-2.0) + Playwright (Apache-2.0) | Can gate CINEMAX's own pages. |
| Performance QA | **Lighthouse** (Apache-2.0) | Optional CI step; heavier install. |
| Media inspection | **ffprobe** (already installed) | Only for files CINEMAX is authorised to inspect. |

No paid service is required for any recommendation above.

---

## 15. CINEMAX integration recommendations

CINEMAX should **not** copy the reference stack (WordPress + jQuery + Owl + ad scripts). Its React/Vite architecture is already cleaner and its search is better. The useful lessons are interface-level.

### 15.1 Player: close real gaps

1. **Real resolution selection.** Only offer a quality menu when a source actually exposes multiple renditions. Detect with `video.videoWidth`/`videoHeight` or HLS `levels`; display measured values (e.g. "1280×720 (measured)") separately from publisher metadata. Never show "4K" without measurement.
2. **Audio-track selection.** The data model already has `audioTracks` and `preferredAudio`; the UI only prints the first track. Add a selector when `audioTracks.length > 1`, persist the choice, and fall back safely.
3. **Next/previous episode.** Add controls and optional autoplay-next on the Watch route, using the existing episode data. Persist progress per `episodeId` (the progress type already supports it).
4. **Resume prompt.** Resume exists; add an explicit "Resume at 12:34 / Start over" choice rather than an automatic seek notice.
5. **Error states.** Existing `handlePlaybackError` mapping is good. Add a "try another source" action in the failure panel.

### 15.2 Detail pages

CINEMAX already has backdrop, poster, cast, crew, content rating, runtime, genres, similar titles, and season/episode filtering. Remaining wins:

- Episode-specific synopsis, still, and air date (reference does **not** do this).
- Authorized trailer link when available (CINEMAX already has i18n strings for it).
- "Where to watch" section limited to verified, authorized providers.
- Technical source facts: measured resolution, licence, attribution, verification date — an area where the reference is weakest.

### 15.3 Images and performance

- Keep **SmartImage**: it already emits `srcset`, `sizes`, lazy loading, and fallbacks. The reference homepage loads **168 images with zero `loading="lazy"` and zero `srcset`** — a clear regression CINEMAX should avoid.
- Add intrinsic `width`/`height` (or the existing ratio wrapper) everywhere to protect CLS.
- Prefer TMDB `w342/w500/w780` variants; do not ship `original`.
- The biggest observed CINEMAX performance risk is **data payload**, not images: the browse index was ~30 MB uncompressed in the last isolated build. Server-side/paginated browse shards or tighter client shards would matter more than image tweaks.
- Search: CINEMAX's debounced shard search is already better than the reference's server-rendered, poorly-ranked search. Keep it; add result-count and no-results states.

### 15.4 Subtitles and audio

- Expand verified VTT coverage for **Arabic, English, French** with explicit language, direction (`rtl`), licence, attribution, and cue count.
- The existing player already supports track selection, delay, size, colour, background, and position — strong. Add `dir="rtl"` layout verification and Arabic font fallback.
- Do not scrape subtitles from the reference site or unlicensed aggregators. Use OpenSubtitles with a proper API key/terms, or licensed transcripts, and verify each track.

### 15.5 Mobile

- CINEMAX is already mobile-first; verify player tap targets, safe-area insets, and fullscreen behaviour on 390×844.
- Never reproduce the reference's overlay ads or chat pop-ups.

### 15.6 What to avoid

- WordPress/jQuery/Owl Carousel migration.
- Registration or download gates for playback.
- Unverified quality labels (`HD`, `4K-HD`).
- Third-party embed servers, mirrors, or proxied streams.
- Ad/push/notification scripts and fake prize creatives.
- Infinite scroll without accessible pagination.
- Reusing the reference's metadata, images, or subtitles in bulk.

---

## 16. Implementation priorities for CINEMAX

| Priority | Work | Why | Effort |
| ---: | --- | --- | --- |
| 1 | Measured resolution + honest quality display | Eliminates the reference's biggest trust defect; data already present | Medium |
| 2 | Audio-track selector | Model already supports it; UI is the only gap | Low–Medium |
| 3 | Next/previous episode + autoplay-next | Completes series UX; reference lacks it | Medium |
| 4 | Episode-level metadata (synopsis, still, air date) | Reference reuses series copy; clear differentiator | Medium (data dependent) |
| 5 | Arabic/English/French verified VTT coverage | Player UI is ready; content is the blocker | High (licensing) |
| 6 | Browse data payload reduction | Largest measured performance cost | High (pipeline) |
| 7 | Image `width`/`height` + AVIF/WebP | Protects CLS and bandwidth | Low–Medium |
| 8 | Resume prompt (resume vs. start over) | Small UX upgrade over automatic seek | Low |
| 9 | Trailer + "where to watch" (authorized only) | Detail-page completeness without piracy | Low–Medium |
| 10 | Accessibility gate integration (axe-core + existing Playwright audit) | Institutionalises quality | Low |

---

## 17. Handoff summary

**Worth adopting (concept only):**

- Video.js-style control inventory as a checklist: captions, audio, playback rate, PiP, fullscreen, quality, chapters.
- Season selector + episode grid with clear `5x1` numbering and air dates.
- Related-titles block on detail pages.
- Poster-first card hierarchy and readable hero metadata.

**Not worth adopting:**

- WordPress/Elementor/jQuery/Owl stack.
- Unverified `4K-HD` badges and the broken live UI.
- Ad/notification scripts, download/registration gates, mirror domains.
- Server-rendered search with weak ranking and no instant results.
- Eager loading 168 images with no responsive sources.

**Bottom line:** the reference wins on breadth and visual familiarity, not on engineering quality or trust. CINEMAX already exceeds it in search, accessibility, source verification, and image handling. The highest-value gaps to close are **honest resolution selection, audio-track selection, and next-episode flow** — all implementable inside the existing React/Vite player without importing anything from this site.

---

*Compiled from normal browser access to publicly rendered pages. Screenshots were reviewed in-session but are not included, to avoid redistributing copyrighted artwork. No CINEMAX source, data, build output, or deployment was modified.*
