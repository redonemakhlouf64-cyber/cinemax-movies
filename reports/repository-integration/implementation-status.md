# Implementation status

Commit base: `89b0a89` (main).

## IMPLEMENTED

- `src/integrations/shared/types.ts` — adapter contracts, `AdapterResult`, diagnostics.
- `src/integrations/shared/validation.ts` — URL/SSRF validation, deadlines, strict UTF-8, offset clamp.
- `src/integrations/subtitles/convert.ts` — SRT/ASS/SSA/VTT → WebVTT, RTL detection, escaping.
- `src/integrations/quality/measure.ts` — ffprobe JSON → measured resolution; honest label.
- `src/integrations/playback/capability.ts` — injected `canPlayType` capability probe.
- `src/integrations/diagnostics/source-health.ts` — 7-stage health classification with injected fetch.
- `scripts/test/integrations.test.mjs` — 22 tests.
- `npm run test:integrations`.

## TESTED

- 22/22 integration tests pass (`node --experimental-strip-types --test`).
- `npm run typecheck` passes.
- `npm run lint` 0 errors, 6 pre-existing warnings.
- `npm run build` passes (see final-qa.md).

## VERIFIED

- Nothing about playback. No source was contacted by the web code.
- STAR 01's earlier read-only scan (separate branch, already merged): 26/26
  registered sources returned ranged video in a Termux probe. That is **not**
  decoded-frame evidence and does not satisfy the playback gate.

## BLOCKED

- Provider integration: every supplied provider is unlicensed for CINEMAX use.
- Browser playback proof: needs Chromium; the Termux Playwright MCP is broken
  (`B-006`), so any claim would have to come from the project's own browser
  script on a working host.
- `hls.js`: licence field reads `NOASSERTION`; must read the LICENSE text first.

## NOT STARTED

- Processing workers (FFmpeg, Anime4K, upscalers).
- Metadata adapters (TMDB/AniList already exist in `src/services/providers/`; no
  new adapter was warranted).
- 100-repository discovery. 34 were inspected with real API metadata; padding to
  100 with unverified entries would violate the no-padding rule.
