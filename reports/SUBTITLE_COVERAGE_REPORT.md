# Subtitle coverage report

Generated: 2026-12-05
Adapter: `scripts/subtitles/opensubtitles.mjs` — **licence gate closed**
Phase 1 detail: `reports/SUBTITLE_PROVIDER_STATUS.md`

---

## 1. Headline

| Metric | Count |
| --- | ---: |
| Sources with verified internal playback | **26** |
| Sources **with** subtitle tracks | **1** |
| Sources with **zero** subtitles | **25 of 26 (96%)** |
| Total subtitle tracks | **15** |
| Subtitle files downloaded by CINEMAX | **0** |
| Subtitles claimed without verification | **0** |

**Only Sintel has subtitles.** Every other playable title honestly reports no
subtitle availability rather than showing an empty selector as if subtitles
existed.

---

## 2. What exists today

The single subtitled source:

```
source    : src-Sintel
provider  : Blender Foundation open movie
licence   : CC BY 3.0
format    : WebVTT (UTF-8)
tracks    : 15
```

| Language | Label | | Language | Label |
| --- | --- | --- | --- | --- |
| `ar` | **العربية** | | `zh-Hant` | 中文（繁體） |
| `en` | **English** | | `zh-Hans` | 中文（简体） |
| `fr` | **Français** | | `ja` | 日本語 |
| `es` | Español | | `ko` | 한국어 |
| `de` | Deutsch | | `ru` | Русский |
| `it` | Italiano | | `nl` | Nederlands |
| `pt` | Português | | `pl` | Polski |
| `tr` | Türkçe | | | |

**All three priority languages are present:** Arabic, English, French.

These tracks ship with the film itself under **CC BY 3.0** — the licence that
permits republication — so they are legitimately distributable.

### Player support for subtitles

From `public/data/streaming/catalog.json` → `features`:

| Feature | Status |
| --- | --- |
| `subtitleSelection` | ✅ true |
| `subtitleDelay` (synchronisation) | ✅ true |
| `rtlSubtitles` (Arabic RTL) | ✅ true |
| `audioTrackSelection` | ✅ true |
| UTF-8 handling | ✅ WebVTT, UTF-8 |

Arabic renders RTL with native labels (`العربية`), not transliterated codes.

---

## 3. The OpenSubtitles adapter — written, gate closed

`scripts/subtitles/opensubtitles.mjs` implements search, download and
provenance recording, but **refuses to store anything by default**:

```js
const allowed = new Set(process.env.OPENSUBTITLES_ALLOWED_LICENCES?.split(',') ?? [])
if (allowed.size === 0)
  return { ok: false, reason: 'no OPENSUBTITLES_ALLOWED_LICENCES configured' }
if (!allowed.has(licence))
  return { ok: false, reason: `licence "${licence}" not on allow-list` }
```

Two independent locks, both closed:

| Lock | State |
| --- | --- |
| `OPENSUBTITLES_API_KEY` | **not set** — no request can be made |
| `OPENSUBTITLES_ALLOWED_LICENCES` | **not set** — even a fetched file is rejected |

### Why the licence lock exists

OpenSubtitles hosts subtitles under a mixture of licences. **A subtitle being
downloadable does not mean it may be redistributed.** The mission is explicit:
*"Do not download or distribute subtitles unless their licensing permits the
intended use."* The adapter therefore:

- records `license`, `sourceUrl` and provenance for every candidate
- stores **only** licences on an explicit allow-list
- defaults to storing **nothing** when the allow-list is empty

The default is deny. That is the correct default for a redistribution decision.

---

## 4. Blockers

| # | Blocker | Owner | Effect |
| --- | --- | --- | --- |
| 1 | `OPENSUBTITLES_API_KEY` | account owner | adapter cannot make any request |
| 2 | `OPENSUBTITLES_ALLOWED_LICENCES` decision | account owner | adapter rejects every candidate file |

**Both require an account-owner action.** No key was invented and no licence
was assumed — a wrong assumption here would mean distributing someone else's
work without permission.

### What a decision would look like

```
OPENSUBTITLES_API_KEY          = <from opensubtitles.com>
OPENSUBTITLES_ALLOWED_LICENCES = <comma-separated licences you have verified>
```

Until both exist, CINEMAX ships **15 verified tracks and nothing else**.

---

## 5. What was deliberately NOT done

- **No subtitle file was downloaded.** The adapter has never run against the
  API.
- **No subtitle was claimed for any of the 25 unsubtitled sources.** They
  render as unavailable.
- **No scraped subtitle site was used.** Only the official API adapter exists.
- **No "15 tracks" extrapolation.** The count is per-source and reported as
  such — it is not a catalogue-wide figure.
- **No timing or sync was fabricated.** Only files present on disk exist.

---

## 6. Coverage in context

| | Titles | With subtitles |
| --- | ---: | ---: |
| Verified internal playback | 26 | **1** |
| Full catalogue | 87,227 | **1** |

Subtitle coverage is **1/26 of playable titles** and **1/87,227 of the
catalogue**. This is stated plainly because a larger number would be false.

Subtitle availability for the wider catalogue depends on:

1. the licence decision above, and
2. sources whose licence already permits redistribution (public-domain and
   CC-licensed works such as the Blender films).

---

## 7. Recommendations

1. **Decide the licence policy first**, then set `OPENSUBTITLES_ALLOWED_LICENCES`.
   The key alone is not enough — the gate will still reject everything.
2. **Prioritise CC-licensed and public-domain sources**, where redistribution
   is already settled and no per-file judgement is needed.
3. **Target the 25 playable sources first** — a small, fully-subtitled playable
   set is more valuable than broad coverage with uncertain rights.
4. **Keep reporting per-source counts**, never a blended catalogue percentage.
5. Preserve Arabic as a first-class subtitle language: the player already
   supports RTL, and `ar` is present on the one subtitled source.

---

## 8. Reproducing

```bash
node scripts/subtitles/opensubtitles.mjs --dry-run   # refuses without a key
npm run data:validate                               # must be 0 errors
npm run test:site                                   # must be 52/52
```
