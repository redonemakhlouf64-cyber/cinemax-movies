# Implementation status

Status vocabulary: **IMPLEMENTED** (code present) · **TESTED** (automated tests pass) ·
**VERIFIED** (real evidence captured) · **BLOCKED** (external blocker) · **NOT STARTED**.

## Exact counts

| Metric | Count |
|---|---|
| Repositories inspected | **105** (14 supplied + 91 discovered) |
| Additional repositories discovered | **91** |
| Repositories approved for direct integration (code copied) | **0** |
| Repositories adapted (documented-format reimplementation) | **2** (`webvtt-py` semantics, `linkinator` approach) |
| Repositories rejected | **4** |
| Integration adapter modules implemented | **8** |
| Worker / integration scripts implemented | **2** (`probe-media.ts`, `export-source-registry.ts`) |
| Processing workers executed | **0** (see processing-benchmarks.json) |
| Sources newly verified this mission | **0** |
| Titles newly playable | **0** (existing 26 native sources untouched) |
| Tests passing | **73** (11 integration + 62 legacy) |
| Production build | **PASS** (11,466 files, `index.html` present) |

All 105 audits live in `reports/repository-research/` (Cell 1 canonical location):
`supplied-repositories.json` (14) + `additional-repositories.json` (91), each with
licence, activity, capabilities, recommendation and reason.

## Adapter modules (`src/integrations/`)

| Module | Responsibility | Status |
|---|---|---|
| `shared/result.ts` | AdapterResult + diagnostic contract | IMPLEMENTED · TESTED |
| `subtitles/webvtt.ts` | WebVTT/SRT parse, timestamp, shift, convert | IMPLEMENTED · TESTED |
| `playback/capabilities.ts` | codec/MSE/HLS capability evaluation | IMPLEMENTED · TESTED |
| `playback/source-classification.ts` | source-type classification | IMPLEMENTED · TESTED |
| `quality/probe.ts` | FFprobe JSON → normalised resolution/codec (native ≠ enhanced) | IMPLEMENTED · TESTED |
| `metadata/identity.ts` | title normalisation + external-id validation | IMPLEMENTED · TESTED |
| `providers/source-registry.ts` | canonical record + safe health merge (never deletes last-good evidence) | IMPLEMENTED · TESTED |
| `workers/job-contract.ts` | browser↔worker job contract (no credentials/shell) | IMPLEMENTED · TESTED |

## Supplied 14 + discovered 91
Every repository has a recorded decision in `reports/repository-research/`.
None is a drop-in web library for a static React/Pages site; they are desktop
apps, CLIs, scrapers, servers or GPU tools, so they are **REFERENCE_ONLY**
(2 ADAPT, 4 REJECT). The shipped adapters are original TypeScript over
documented formats — zero new runtime dependencies, no copyleft code copied.

## BLOCKED
- **Playback growth for the mainstream catalogue**: no lawful free embed provider
  exists (NexStream destination returns 403 + CF challenge + X-Frame-Options).
- **Processing workers**: require an external executor (Termux/Actions/local);
  GitHub Pages cannot run native binaries. Not executed here.

## NOT STARTED
- FFmpeg/Anime4K/upscaler/ASR worker runs and benchmarks.
- Incremental catalogue ingestion of newly verified sources (none verified yet).
