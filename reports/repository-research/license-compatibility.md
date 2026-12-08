# Licence compatibility

## Summary by declared licence

| Licence | Count |
|---|---:|
| MIT | 37 |
| NOASSERTION | 15 |
| GPL-3.0 | 11 |
| none | 8 |
| Apache-2.0 | 7 |
| AGPL-3.0 | 6 |
| GPL-2.0 | 5 |
| Unlicense | 3 |
| LGPL-2.1 | 3 |
| BSD-2-Clause | 3 |
| MPL-2.0 | 3 |
| BSD-3-Clause | 2 |
| ISC | 1 |
| proprietary-terms | 1 |

## Obligations for anything reused

- **No code was copied from any GPL/AGPL repository.** Those (25 projects) are REFERENCE_ONLY: we re-implemented ideas (progress merge, library model) as original TypeScript, so no copyleft obligations attach to CINEMAX.
- **Permissive (MIT/Apache/BSD/ISC) projects** are also REFERENCE_ONLY unless noted; the shipped adapters are original code based on documented formats (SRT/WebVTT/FFprobe JSON), not ported source.
- **Projects with no licence file** (animos, AniCh) or NOASSERTION (Waifu2x, mpv, HandBrake) must NOT be copied — they stay reference-only.
- **REJECT** items are unauthorized-extraction / piracy-oriented and are not used at all.

## Integrated web modules (original code)

| Module | Basis | Obligation |
|---|---|---|
| src/integrations/subtitles/subtitles.ts | WebVTT/SRT documented formats (adapted from webvtt-py semantics) | None — original implementation |
| src/integrations/quality/ffprobe.ts | FFprobe JSON schema (documented) | None — original implementation |
| src/integrations/playback/capabilities.ts | HTMLMediaElement/MSE APIs | None — original implementation |
| src/integrations/tracking/watch-progress.ts | original | None |
| src/integrations/registry/source-registry.ts | original | None |
| src/integrations/diagnostics/failure.ts | original | None |
