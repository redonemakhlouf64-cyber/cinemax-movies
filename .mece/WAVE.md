# WAVE — Media Engineering Integration

Branch: `agent4/media-repository-integration` (base `origin/main`)
Scope: turn open-source media repositories into a coordinated adapter layer
inside CINEMAX, without rebuilding the app or adding a hosting platform.

## Cells (mutually exclusive file ownership)

| Cell | Name | Owns |
|---|---|---|
| CELL-1 | Repository Research | `reports/repository-research/`, `scripts/research/` |
| CELL-2 | Metadata & Quality Adapters | `src/integrations/metadata/`, `src/integrations/quality/`, `src/integrations/shared/` |
| CELL-3 | Player & Subtitle Integrations | `src/integrations/subtitles/`, `src/integrations/playback/` |
| CELL-4 | Media Processing Workers | `src/integrations/workers/`, `scripts/integrations/` |
| CELL-5 | Security / Licence / Safety | `reports/repository-integration/security-review.md`, `license-compatibility.md`, `rejected-repositories.md`, policy tests |
| CELL-6 | Master Integration & QA | coordination, `reports/repository-integration/{implementation-status,final-qa}.md`, `.mece/` |

## Rules applied
- No cell overwrites another cell's files. The pre-existing uncommitted work on
  this branch (adapters + reports from a parallel run) was **preserved**, not
  replaced; CELL-1's complete 105-audit was added under its own folder.
- No merge/deploy to `main`. Draft PR only.
- Publish gate: only `PLAYBACK_VERIFIED` + authorized + evidenced sources.

## Wave status
- Inspect + rank: DONE (105 repositories).
- Architecture + contracts: DONE (8 adapter modules).
- Low-risk integrations: DONE + TESTED.
- Processing workers: NOT STARTED (external executor required).
- Playback/provider integration: BLOCKED for mainstream catalogue (no lawful provider).
- QA: PASS (73 tests, build PASS).
